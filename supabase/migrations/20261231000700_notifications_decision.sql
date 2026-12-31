-- Notifications : le demandeur est prévenu quand sa demande est validée ou rejetée
-- (avec le motif du rejet). À exécuter après 20261231000600_notifications.sql.

alter table public.notifications add column if not exists reason text;

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('expense_submitted', 'expense_approved', 'expense_rejected'));

create or replace function public.notify_expense_decided()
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
  if new.type <> 'expense' or new.reverses_id is not null
     or old.status <> 'pending_approval' or new.status not in ('approved', 'rejected') then
    return new;
  end if;
  -- Pas de notification à soi-même (Directeur financier qui statue sur sa propre demande).
  if new.approved_by is not distinct from new.created_by then
    return new;
  end if;

  select coalesce(nullif(trim(p.full_name), ''), p.email) into v_actor
  from public.profiles p where p.id = new.approved_by;
  select a.currency into v_currency from public.accounts a where a.id = new.account_id;
  select c.name into v_category from public.categories c where c.id = new.category_id;

  insert into public.notifications
    (recipient_id, kind, transaction_id, actor_id, actor_name, amount, currency, category_name, notes, reason)
  select p.id,
         case new.status when 'approved' then 'expense_approved' else 'expense_rejected' end,
         new.id, new.approved_by, coalesce(v_actor, ''), new.amount, v_currency, v_category, new.notes,
         case when new.status = 'rejected' then new.rejection_reason end
  from public.profiles p
  where p.id = new.created_by and p.is_active
  on conflict (recipient_id, kind, transaction_id) do nothing;

  return new;
end;
$$;

revoke all on function public.notify_expense_decided() from public, anon, authenticated;

drop trigger if exists transactions_notify_decided on public.transactions;
create trigger transactions_notify_decided
  after update of status on public.transactions
  for each row execute function public.notify_expense_decided();
