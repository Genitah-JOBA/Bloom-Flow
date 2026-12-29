-- =============================================================================
-- BloomFlow — Le reçu se joint APRÈS la validation
--
-- Décision du 29/12/2026 (écart au cahier des charges V1.3, Module C) :
-- on demande l'accord avant d'acheter ; le reçu n'existe qu'après l'achat.
--
--   Brouillon → En attente → Validée (le compte est débité)
--                              → « Justificatif manquant » tant que le reçu n'est pas joint
--                              → le demandeur joint le reçu : dépense justifiée
--
-- Règles :
--   - Le reçu est facultatif à la demande (on peut le joindre d'emblée s'il existe).
--   - Sur une dépense validée sans reçu, son créateur peut joindre le reçu une seule fois.
--     Aucune autre colonne ne change ; une fois joint, le reçu est figé comme le reste.
-- =============================================================================

alter table public.transactions drop constraint if exists transactions_receipt_required;

create index if not exists transactions_missing_receipt_idx on public.transactions (created_by)
  where type = 'expense' and status = 'approved' and receipt_path is null and reverses_id is null;

-- Garde des transactions : ajoute l'exception « justificatif après validation ».
create or replace function public.guard_transaction_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_role      public.user_role := public.current_user_role();
  v_api       boolean := public.is_api_user();
  v_source    public.accounts%rowtype;
  v_target    public.accounts%rowtype;
  v_category  public.categories%rowtype;
  v_original  public.transactions%rowtype;
begin
  -- Suppression : jamais une transaction approuvée ; seulement les brouillons via l'API.
  if tg_op = 'DELETE' then
    if old.status = 'approved' then
      raise exception 'Une transaction approuvée ne peut pas être supprimée : passez une écriture de contre-passation.'
        using errcode = '42501';
    end if;
    if v_api and old.status <> 'draft' then
      raise exception 'Seul un brouillon peut être supprimé.' using errcode = '42501';
    end if;
    return old;
  end if;

  -- Exception : joindre le reçu d'une dépense validée qui n'en avait pas.
  if tg_op = 'UPDATE'
     and old.status = 'approved' and old.type = 'expense'
     and old.receipt_path is null and new.receipt_path is not null
     and old.reverses_id is null then
    if (to_jsonb(new) - 'receipt_path' - 'updated_at') <> (to_jsonb(old) - 'receipt_path' - 'updated_at') then
      raise exception 'Sur une dépense validée, seul le justificatif peut être ajouté.' using errcode = '42501';
    end if;
    if v_api then
      if old.created_by <> auth.uid() then
        raise exception 'Seul le demandeur peut joindre le justificatif de sa dépense.' using errcode = '42501';
      end if;
      if split_part(new.receipt_path, '/', 1) <> auth.uid()::text then
        raise exception 'La pièce justificative doit être déposée dans votre propre dossier.' using errcode = '42501';
      end if;
    end if;
    return new;
  end if;

  -- Inaltérabilité : une transaction approuvée ou rejetée est figée.
  if tg_op = 'UPDATE' and old.status in ('approved', 'rejected') then
    raise exception 'Une transaction % ne peut plus être modifiée.',
      case old.status when 'approved' then 'approuvée' else 'rejetée' end
      using errcode = '42501';
  end if;

  -- Cohérence des comptes et de la catégorie.
  select * into v_source from public.accounts where id = new.account_id;
  if v_source.is_archived then
    raise exception 'Le compte « % » est archivé.', v_source.name using errcode = '23514';
  end if;

  if new.type = 'transfer' then
    select * into v_target from public.accounts where id = new.target_account_id;
    if v_target.is_archived then
      raise exception 'Le compte cible « % » est archivé.', v_target.name using errcode = '23514';
    end if;
    if v_target.currency <> v_source.currency then
      raise exception 'Un virement interne doit relier deux comptes de même devise (% → %).',
        v_source.currency, v_target.currency using errcode = '23514';
    end if;
  else
    select * into v_category from public.categories where id = new.category_id;
    if v_category.type::text <> new.type::text then
      raise exception 'La catégorie « % » ne correspond pas au type de mouvement.', v_category.name
        using errcode = '23514';
    end if;
  end if;

  -- Contre-passation : même type, mêmes comptes, même montant qu'une transaction approuvée.
  if new.reverses_id is not null then
    select * into v_original from public.transactions where id = new.reverses_id;
    if v_original.status <> 'approved' then
      raise exception 'Seule une transaction approuvée peut être contre-passée.' using errcode = '23514';
    end if;
    if v_original.reverses_id is not null then
      raise exception 'Une contre-passation ne peut pas elle-même être contre-passée.' using errcode = '23514';
    end if;
    if (new.type, new.account_id, new.target_account_id, new.amount)
       is distinct from (v_original.type, v_original.account_id, v_original.target_account_id, v_original.amount) then
      raise exception 'La contre-passation doit reprendre le type, les comptes et le montant de l''original.'
        using errcode = '23514';
    end if;
  end if;

  -- Les règles qui suivent ne concernent que les utilisateurs de l'API.
  if not v_api then
    if new.status = 'approved' and new.approved_at is null then
      new.approved_at := now();
    end if;
    return new;
  end if;

  -- Pièce justificative : uniquement dans le dossier de son déposant.
  if new.receipt_path is not null
     and (tg_op = 'INSERT' or new.receipt_path is distinct from old.receipt_path)
     and split_part(new.receipt_path, '/', 1) <> auth.uid()::text then
    raise exception 'La pièce justificative doit être déposée dans votre propre dossier.'
      using errcode = '42501';
  end if;

  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    new.approved_by := null;
    new.approved_at := null;
    new.rejection_reason := null;

    if new.type = 'expense' and new.reverses_id is null then
      if new.status not in ('draft', 'pending_approval') then
        raise exception 'Une demande de dépense est créée en brouillon ou en attente de validation.'
          using errcode = '42501';
      end if;
    else
      if v_role is distinct from 'admin' then
        raise exception 'Seul le Directeur financier enregistre les entrées, virements et contre-passations.'
          using errcode = '42501';
      end if;
      new.status := 'approved';
    end if;
  else
    if new.type <> old.type then
      raise exception 'Le type d''un mouvement ne peut pas être changé.' using errcode = '42501';
    end if;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    new.reverses_id := old.reverses_id;

    if old.status = 'draft' then
      if old.created_by <> auth.uid() then
        raise exception 'Seul le créateur peut modifier un brouillon.' using errcode = '42501';
      end if;
      if new.status not in ('draft', 'pending_approval') then
        raise exception 'Un brouillon ne peut qu''être modifié ou soumis à validation.' using errcode = '42501';
      end if;
      new.approved_by := null;
      new.approved_at := null;
      new.rejection_reason := null;

    elsif old.status = 'pending_approval' then
      if v_role is distinct from 'admin' then
        raise exception 'Une demande en attente est verrouillée : seul le Directeur financier peut la valider ou la rejeter.'
          using errcode = '42501';
      end if;
      if new.status not in ('approved', 'rejected') then
        raise exception 'Une demande en attente ne peut être que validée ou rejetée.' using errcode = '42501';
      end if;
      if (new.account_id, new.target_account_id, new.category_id, new.type, new.amount,
          new.receipt_path, new.transaction_date, new.notes)
         is distinct from
         (old.account_id, old.target_account_id, old.category_id, old.type, old.amount,
          old.receipt_path, old.transaction_date, old.notes) then
        raise exception 'Le contenu d''une demande en attente ne peut pas être modifié.' using errcode = '42501';
      end if;
      new.approved_by := auth.uid();
      new.approved_at := now();
      if new.status = 'approved' then
        new.rejection_reason := null;
      end if;
    end if;
  end if;

  if new.status = 'approved' and new.approved_at is null then
    new.approved_by := auth.uid();
    new.approved_at := now();
  end if;

  return new;
end;
$$;

-- RLS : le demandeur peut mettre à jour sa dépense validée sans reçu (le trigger
-- n'autorise que l'ajout du reçu).
drop policy if exists "transactions: justificatif après validation" on public.transactions;
create policy "transactions: justificatif après validation" on public.transactions
  for update to authenticated
  using (
    type = 'expense' and status = 'approved' and receipt_path is null and reverses_id is null
    and created_by = auth.uid() and public.has_role('dg', 'cto', 'admin')
  )
  with check (status = 'approved' and created_by = auth.uid() and receipt_path is not null);
