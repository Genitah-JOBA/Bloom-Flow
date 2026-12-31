-- Notifications internes.
-- Quand une demande de dépense passe « en attente de validation » (création directe
-- ou soumission d'un brouillon), les cadres actifs (DG, Directeur technique,
-- Directeur financier) sont notifiés, sauf l'auteur de la demande.
-- La notification contient un résumé figé (montant, devise, catégorie, auteur) :
-- le DG et le Directeur technique ne lisent pas les transactions des autres.

create table if not exists public.notifications (
  id              uuid primary key default gen_random_uuid(),
  recipient_id    uuid not null references public.profiles (id) on delete cascade,
  kind            text not null check (kind in ('expense_submitted')),
  transaction_id  uuid references public.transactions (id) on delete cascade,
  actor_id        uuid references public.profiles (id) on delete set null,
  actor_name      text not null default '',
  amount          numeric(15, 2),
  currency        public.currency_code,
  category_name   text,
  notes           text,
  read_at         timestamptz,
  created_at      timestamptz not null default now()
);

create index if not exists notifications_recipient_idx
  on public.notifications (recipient_id, created_at desc);
create index if not exists notifications_unread_idx
  on public.notifications (recipient_id) where read_at is null;
create unique index if not exists notifications_once_idx
  on public.notifications (recipient_id, kind, transaction_id);

alter table public.notifications enable row level security;

drop policy if exists "notifications: lecture" on public.notifications;
create policy "notifications: lecture" on public.notifications
  for select to authenticated
  using (recipient_id = auth.uid() and public.current_user_role() is not null);

drop policy if exists "notifications: marquer comme lue" on public.notifications;
create policy "notifications: marquer comme lue" on public.notifications
  for update to authenticated
  using (recipient_id = auth.uid() and public.current_user_role() is not null)
  with check (recipient_id = auth.uid());

-- Aucune création ni suppression depuis l'API : seul le trigger écrit.
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

create or replace function public.notify_expense_submitted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor    text;
  v_currency public.currency_code;
  v_category text;
begin
  if new.type <> 'expense' or new.reverses_id is not null or new.status <> 'pending_approval' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'pending_approval' then
    return new;
  end if;

  select coalesce(nullif(trim(p.full_name), ''), p.email) into v_actor
  from public.profiles p where p.id = new.created_by;
  select a.currency into v_currency from public.accounts a where a.id = new.account_id;
  select c.name into v_category from public.categories c where c.id = new.category_id;

  insert into public.notifications
    (recipient_id, kind, transaction_id, actor_id, actor_name, amount, currency, category_name, notes)
  select p.id, 'expense_submitted', new.id, new.created_by, coalesce(v_actor, ''),
         new.amount, v_currency, v_category, new.notes
  from public.profiles p
  where p.is_active
    and p.role in ('dg', 'cto', 'admin')
    and p.id <> new.created_by
  on conflict (recipient_id, kind, transaction_id) do nothing;

  return new;
end;
$$;

revoke all on function public.notify_expense_submitted() from public, anon, authenticated;

drop trigger if exists transactions_notify_submitted on public.transactions;
create trigger transactions_notify_submitted
  after insert or update of status on public.transactions
  for each row execute function public.notify_expense_submitted();
