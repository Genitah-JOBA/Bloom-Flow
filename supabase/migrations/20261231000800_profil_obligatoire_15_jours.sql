-- Fiche personnelle obligatoire sous 15 jours.
-- Un compte dont la fiche (nom, CIN/passeport, téléphone, adresse) n'est pas complète
-- 15 jours après sa création est désactivé automatiquement. Les Directeurs financiers
-- sont prévenus par une notification. Le Directeur financier lui-même n'est jamais
-- désactivé automatiquement (il ne doit pas pouvoir perdre l'accès à l'administration).
-- Quand il réactive un compte dont la fiche est toujours incomplète, un nouveau délai
-- de 15 jours commence.
-- À exécuter après 20261231000700_notifications_decision.sql.

-- 1. Fiche complète ? ----------------------------------------------------------
create or replace function public.profile_is_complete(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profile_details d
    where d.id = p_id
      and length(trim(coalesce(d.last_name, ''))) > 0
      and length(trim(coalesce(d.id_document, ''))) > 0
      and length(trim(coalesce(d.phone, ''))) > 0
      and length(trim(coalesce(d.address, ''))) > 0
  )
$$;
revoke all on function public.profile_is_complete(uuid) from public, anon;
grant execute on function public.profile_is_complete(uuid) to authenticated;

-- 2. Échéance par compte (NULL = fiche complète, plus d'échéance) ---------------
-- Colonnes gérées par la base uniquement : l'API ne modifie des profils que
-- full_name, department, role et is_active (droits par colonne).
alter table public.profiles add column if not exists profile_due_at timestamptz;
alter table public.profiles add column if not exists auto_deactivated_at timestamptz;
alter table public.profiles alter column profile_due_at set default (now() + interval '15 days');

comment on column public.profiles.profile_due_at is
  'Date limite pour compléter la fiche personnelle ; NULL quand elle est complète. Au-delà, le compte est désactivé automatiquement.';
comment on column public.profiles.auto_deactivated_at is
  'Désactivation automatique (fiche incomplète) ; remis à NULL à la réactivation.';

-- Comptes existants : 15 jours à partir d'aujourd'hui (pas de désactivation surprise).
update public.profiles p
set profile_due_at = case when public.profile_is_complete(p.id) then null else now() + interval '15 days' end;

-- La fiche suit son état : complète → plus d'échéance ; redevenue incomplète → 15 jours.
create or replace function public.profile_details_sync_deadline()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles p
  set profile_due_at = case
    when public.profile_is_complete(p.id) then null
    else coalesce(p.profile_due_at, now() + interval '15 days')
  end
  where p.id = new.id;
  return new;
end;
$$;
revoke all on function public.profile_details_sync_deadline() from public, anon, authenticated;

drop trigger if exists profile_details_sync_deadline on public.profile_details;
create trigger profile_details_sync_deadline
  after insert or update on public.profile_details
  for each row execute function public.profile_details_sync_deadline();

-- 3. Réactivation : nouveau délai si la fiche est toujours incomplète -----------
create or replace function public.profile_deadline_on_reactivation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_active and not old.is_active then
    new.auto_deactivated_at := null;
    if public.profile_is_complete(new.id) then
      new.profile_due_at := null;
    else
      new.profile_due_at := greatest(coalesce(old.profile_due_at, now()), now() + interval '15 days');
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.profile_deadline_on_reactivation() from public, anon, authenticated;

drop trigger if exists profiles_deadline_on_reactivation on public.profiles;
create trigger profiles_deadline_on_reactivation
  before update of is_active on public.profiles
  for each row execute function public.profile_deadline_on_reactivation();

-- 4. Notifications : nouveau type « compte désactivé » --------------------------
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('expense_submitted', 'expense_approved', 'expense_rejected', 'account_deactivated'));

-- 5. Désactivation -------------------------------------------------------------
-- Le garde-fou des profils laisse passer la désactivation automatique : le drapeau
-- « bloomflow.system » n'est posé que par deactivate_incomplete_profiles (security
-- definer). Il n'est pas accessible depuis l'API (PostgREST n'expose que le schéma public).
create or replace function public.guard_profile_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_api_user() or current_setting('bloomflow.system', true) = 'on' then
    return new;
  end if;

  if new.id <> old.id or new.email <> old.email or new.created_at <> old.created_at then
    raise exception 'Identifiant, email et date de création ne sont pas modifiables ici.'
      using errcode = '42501';
  end if;

  if (new.role, new.is_active) is distinct from (old.role, old.is_active) then
    if not public.has_role('admin') then
      raise exception 'Seul le Directeur financier peut changer un rôle ou activer un compte.'
        using errcode = '42501';
    end if;
    -- Garde-fou : le Directeur financier ne peut pas se retirer ses propres droits.
    if new.id = auth.uid() then
      raise exception 'Vous ne pouvez pas modifier votre propre rôle ni désactiver votre propre compte.'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

-- p_only : limiter à un compte (vérification à la connexion) ; NULL = tous.
create or replace function public.deactivate_incomplete_profiles(p_only uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  perform set_config('bloomflow.system', 'on', true);
  with expired as (
    update public.profiles p
    set is_active = false, auto_deactivated_at = now()
    where p.is_active
      and p.role <> 'admin'
      and p.profile_due_at < now()
      and (p_only is null or p.id = p_only)
      and not public.profile_is_complete(p.id)
    returning p.id, coalesce(nullif(trim(p.full_name), ''), p.email) as name
  ), notified as (
    insert into public.notifications (recipient_id, kind, actor_id, actor_name)
    select a.id, 'account_deactivated', e.id, e.name
    from expired e
    cross join public.profiles a
    where a.role = 'admin' and a.is_active
    returning 1
  )
  select count(*) into v_count from expired;
  perform set_config('bloomflow.system', 'off', true);
  return v_count;
end;
$$;
revoke all on function public.deactivate_incomplete_profiles(uuid) from public, anon, authenticated;

-- Vérification de son propre compte (appelée par l'application quand l'échéance
-- est passée) : ne peut désactiver que soi-même, et seulement si la fiche est incomplète.
create or replace function public.enforce_my_profile_deadline()
returns boolean
language sql
security definer
set search_path = ''
as $$
  select auth.uid() is not null and public.deactivate_incomplete_profiles(auth.uid()) > 0
$$;
revoke all on function public.enforce_my_profile_deadline() from public, anon;
grant execute on function public.enforce_my_profile_deadline() to authenticated;

-- 6. Passage automatique toutes les heures (pg_cron, disponible sur Supabase) ----
do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'bloomflow-profils-incomplets';
  perform cron.schedule('bloomflow-profils-incomplets', '0 * * * *', 'select public.deactivate_incomplete_profiles()');
exception when others then
  raise notice 'pg_cron indisponible (%), la vérification se fera à la connexion uniquement.', sqlerrm;
end;
$$;
