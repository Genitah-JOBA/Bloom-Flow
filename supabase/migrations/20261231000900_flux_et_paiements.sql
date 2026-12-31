-- Flux interne / externe et détails des paiements reçus.
--
-- Flux :
--   interne  : ce qui reste dans l'entreprise (dépenses des collaborateurs, virements
--              entre comptes, apports ou remboursements internes) ;
--   externe  : entre l'entreprise et ses clients (encaissements, paiements de factures).
-- Dépenses et virements sont toujours internes ; une entrée est externe par défaut.
-- Une contre-passation reprend le flux de l'écriture qu'elle annule.
--
-- Détails d'un paiement reçu (entrée sur un compte autre que la caisse) :
--   Mobile Money : nom et numéro de l'émetteur, date de l'envoi (obligatoires) ;
--   Banque       : nom de la banque, nom de l'émetteur, date de l'envoi (obligatoires),
--                  numéro de compte de l'émetteur (facultatif).
-- À exécuter après 20261231000800_profil_obligatoire_15_jours.sql.

alter table public.transactions add column if not exists flow text;
alter table public.transactions add column if not exists payer_name text;
alter table public.transactions add column if not exists payer_phone text;
alter table public.transactions add column if not exists payer_bank text;
alter table public.transactions add column if not exists payer_account text;
alter table public.transactions add column if not exists sent_on date;

-- Historique : entrées externes, le reste interne ; contre-passations comme l'original.
-- (Mise à jour directe : seul un superutilisateur passe le garde-fou des écritures validées.)
alter table public.transactions disable trigger user;
update public.transactions set flow = case when type = 'income' then 'external' else 'internal' end where flow is null;
update public.transactions r set flow = o.flow
from public.transactions o where r.reverses_id = o.id and r.flow is distinct from o.flow;
alter table public.transactions enable trigger user;

alter table public.transactions alter column flow set not null;
alter table public.transactions drop constraint if exists transactions_flow_check;
alter table public.transactions add constraint transactions_flow_check check (flow in ('internal', 'external'));
create index if not exists transactions_flow_idx on public.transactions (flow);

comment on column public.transactions.flow is
  'internal : au sein de l''entreprise ; external : entre l''entreprise et un client.';

create or replace function public.transactions_flow_and_payment()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_type   public.account_type;
  v_orig   public.transactions%rowtype;
begin
  -- Une écriture enregistrée ne change ni de flux ni de détails de paiement.
  if tg_op = 'UPDATE' then
    new.flow := old.flow;
    new.payer_name := old.payer_name;
    new.payer_phone := old.payer_phone;
    new.payer_bank := old.payer_bank;
    new.payer_account := old.payer_account;
    new.sent_on := old.sent_on;
    return new;
  end if;

  if new.reverses_id is not null then
    select * into v_orig from public.transactions where id = new.reverses_id;
    new.flow := coalesce(v_orig.flow, 'internal');
    new.payer_name := null; new.payer_phone := null; new.payer_bank := null;
    new.payer_account := null; new.sent_on := null;
    return new;
  end if;

  if new.type <> 'income' then
    new.flow := 'internal';
    new.payer_name := null; new.payer_phone := null; new.payer_bank := null;
    new.payer_account := null; new.sent_on := null;
    return new;
  end if;

  new.flow := coalesce(new.flow, 'external');
  new.payer_name := nullif(trim(new.payer_name), '');
  new.payer_phone := nullif(trim(new.payer_phone), '');
  new.payer_bank := nullif(trim(new.payer_bank), '');
  new.payer_account := nullif(trim(new.payer_account), '');

  select a.type into v_type from public.accounts a where a.id = new.account_id;

  if v_type = 'cash' or v_type is null then
    new.payer_name := null; new.payer_phone := null; new.payer_bank := null;
    new.payer_account := null; new.sent_on := null;
    return new;
  end if;

  if v_type = 'mobile_money' then
    new.payer_bank := null;
    new.payer_account := null;
    if new.payer_name is null or new.payer_phone is null or new.sent_on is null then
      raise exception 'Paiement Mobile Money : indiquez le nom et le numéro de l''émetteur, et la date de l''envoi.'
        using errcode = '23514';
    end if;
  elsif v_type = 'bank' then
    new.payer_phone := null;
    if new.payer_bank is null or new.payer_name is null or new.sent_on is null then
      raise exception 'Paiement par banque : indiquez le nom de la banque, le nom de l''émetteur et la date de l''envoi.'
        using errcode = '23514';
    end if;
  end if;

  if new.sent_on > new.transaction_date then
    raise exception 'La date de l''envoi ne peut pas être postérieure à la date d''encaissement.' using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists transactions_flow_and_payment on public.transactions;
create trigger transactions_flow_and_payment
  before insert or update on public.transactions
  for each row execute function public.transactions_flow_and_payment();

-- Paiement d'une facture : flux externe, avec les détails du paiement -----------
drop function if exists public.record_invoice_payment(uuid, uuid, date, uuid);
create or replace function public.record_invoice_payment(
  p_invoice_id    uuid,
  p_account_id    uuid,
  p_payment_date  date,
  p_category_id   uuid,
  p_payer_name    text default null,
  p_payer_phone   text default null,
  p_payer_bank    text default null,
  p_payer_account text default null,
  p_sent_on       date default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_inv      public.invoices%rowtype;
  v_currency public.currency_code;
  v_client   text;
  v_tx       uuid;
begin
  if not public.has_role('admin') then
    raise exception 'Seul le Directeur financier enregistre les paiements.' using errcode = '42501';
  end if;

  select * into v_inv from public.invoices where id = p_invoice_id for update;
  if v_inv.id is null or v_inv.type <> 'invoice' then
    raise exception 'Facture introuvable.' using errcode = 'P0002';
  end if;
  if v_inv.status not in ('sent', 'overdue') then
    raise exception 'Seule une facture émise et non payée peut être encaissée.' using errcode = '23514';
  end if;
  if p_payment_date is null or p_payment_date < v_inv.issue_date then
    raise exception 'La date de règlement ne peut pas précéder la date de la facture (%).',
      to_char(v_inv.issue_date, 'DD/MM/YYYY') using errcode = '23514';
  end if;
  if p_payment_date > public.today_mg() then
    raise exception 'La date de règlement ne peut pas être dans le futur.' using errcode = '23514';
  end if;

  select currency into v_currency from public.accounts where id = p_account_id;
  if v_currency is null then
    raise exception 'Compte introuvable.' using errcode = 'P0002';
  end if;
  if v_currency <> v_inv.currency then
    raise exception 'Le compte crédité doit être en % comme la facture.', v_inv.currency using errcode = '23514';
  end if;

  select name into v_client from public.clients where id = v_inv.client_id;

  insert into public.transactions
    (account_id, category_id, type, amount, status, transaction_date, notes, flow,
     payer_name, payer_phone, payer_bank, payer_account, sent_on)
  values (p_account_id, p_category_id, 'income', v_inv.total_ttc, 'approved', p_payment_date,
          'Encaissement ' || v_inv.invoice_number || ' — ' || v_client, 'external',
          p_payer_name, p_payer_phone, p_payer_bank, p_payer_account, p_sent_on)
  returning id into v_tx;

  update public.invoices set status = 'paid', transaction_id = v_tx where id = p_invoice_id;
  return v_tx;
end;
$$;

revoke all on function public.record_invoice_payment(uuid, uuid, date, uuid, text, text, text, text, date) from public, anon;
grant execute on function public.record_invoice_payment(uuid, uuid, date, uuid, text, text, text, text, date) to authenticated;
