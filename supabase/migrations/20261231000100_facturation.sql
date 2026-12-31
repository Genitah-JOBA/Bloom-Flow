-- =============================================================================
-- BloomFlow — Phase 3 : facturation, devis et clients (cahier des charges V1.3, Module D)
--
--   1. Numéro attribué à l'ÉMISSION (sortie du brouillon), pas à la création :
--      un brouillon se supprime, donc numéroter à la création laisserait des trous
--      dans la séquence DEV-/FAC-. À l'émission, la date d'émission devient le jour
--      même (heure d'Antananarivo) et l'échéance garde le même délai.
--   2. Machine à états des documents + inaltérabilité du contenu émis.
--   3. RPC save_invoice_draft      : en-tête + lignes d'un brouillon, en une transaction.
--   4. RPC convert_quote_to_invoice: devis accepté → facture brouillon (un clic).
--   5. RPC record_invoice_payment  : « Enregistrer le paiement » → transaction income
--      approuvée + facture payée, atomiquement.
--   6. Contre-passation d'un encaissement : la facture redevient « émise ».
--   7. company_settings : mentions légales d'Oddity in Bloom (PDF).
--
-- Statuts :
--   Devis   : draft → sent → accepted | declined | cancelled ; accepted → cancelled (si non converti)
--   Facture : draft → sent → paid (RPC) | cancelled
--   « Échue » n'est pas stocké : une facture émise dont l'échéance est passée est échue.
-- =============================================================================

-- Date du jour à Antananarivo (le serveur Supabase est en UTC).
create function public.today_mg()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'Indian/Antananarivo')::date
$$;

-- -----------------------------------------------------------------------------
-- 1. Numérotation à l'émission
-- -----------------------------------------------------------------------------

alter table public.invoices alter column invoice_number drop default;
alter table public.invoices alter column invoice_number drop not null;
update public.invoices set invoice_number = null where status = 'draft';
alter table public.invoices
  add constraint invoices_number_when_issued check ((status = 'draft') = (invoice_number is null));

alter table public.invoices add column issued_at timestamptz;

create or replace function public.assign_invoice_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year   integer;
  v_number integer;
begin
  if tg_op = 'UPDATE' then
    if new.type <> old.type then
      raise exception 'Le type d''un document (devis ou facture) ne change pas.' using errcode = '42501';
    end if;
    if old.invoice_number is not null then
      if new.invoice_number is distinct from old.invoice_number then
        raise exception 'Le numéro d''un devis ou d''une facture est inaltérable.' using errcode = '42501';
      end if;
      return new;
    end if;
  end if;

  if new.status = 'draft' then
    new.invoice_number := null;
    return new;
  end if;

  -- Émission : date du jour, même délai d'échéance, numéro suivant de l'année.
  if new.due_date is not null then
    new.due_date := public.today_mg() + (new.due_date - new.issue_date);
  end if;
  new.issue_date := public.today_mg();
  new.issued_at := now();
  v_year := extract(year from new.issue_date)::integer;

  insert into public.invoice_counters as c (type, year, last_number)
  values (new.type, v_year, 1)
  on conflict (type, year) do update set last_number = c.last_number + 1
  returning last_number into v_number;

  new.invoice_number := case new.type when 'quote' then 'DEV' else 'FAC' end
    || '-' || v_year || '-' || lpad(v_number::text, 4, '0');
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. Machine à états et inaltérabilité
-- -----------------------------------------------------------------------------

-- Une facture par devis (hors factures annulées).
create unique index invoices_one_invoice_per_quote on public.invoices (quote_id)
  where quote_id is not null and status <> 'cancelled';

-- Création : toujours en brouillon ; une facture issue d'un devis exige un devis accepté.
create function public.guard_invoice_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_quote public.invoices%rowtype;
begin
  if new.status <> 'draft' then
    raise exception 'Un devis ou une facture est créé en brouillon, puis émis.' using errcode = '42501';
  end if;
  new.transaction_id := null;
  if new.quote_id is not null then
    select * into v_quote from public.invoices where id = new.quote_id;
    if v_quote.type is distinct from 'quote' or v_quote.status is distinct from 'accepted' then
      raise exception 'Seul un devis accepté peut être converti en facture.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger guard_invoice_insert before insert on public.invoices
  for each row execute function public.guard_invoice_insert();

create or replace function public.guard_invoice_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_tx public.transactions%rowtype;
  v_account_currency public.currency_code;
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then
      raise exception 'Seul un brouillon de devis ou de facture peut être supprimé : annulez le document émis.'
        using errcode = '42501';
    end if;
    return old;
  end if;

  -- Les totaux viennent des lignes : toute saisie directe est ignorée.
  if pg_trigger_depth() = 1 then
    new.subtotal_ht := old.subtotal_ht;
    new.tax_total := old.tax_total;
    new.total_ttc := old.total_ttc;
  end if;

  -- Contre-passation de l'encaissement (trigger reopen_invoice_on_reversal uniquement).
  if old.status = 'paid' and new.status = 'sent'
     and pg_trigger_depth() > 1 and current_setting('bloomflow.reopen_invoice', true) = 'on' then
    new.transaction_id := null;
    return new;
  end if;

  if old.status in ('paid', 'cancelled', 'declined') then
    raise exception 'Ce document est %, il ne peut plus être modifié.',
      case old.status when 'paid' then 'payé' when 'cancelled' then 'annulé' else 'refusé' end
      using errcode = '42501';
  end if;

  if old.status = 'draft' then
    if new.status not in ('draft', 'sent') then
      raise exception 'Un brouillon est modifié, émis ou supprimé.' using errcode = '42501';
    end if;
    if new.transaction_id is not null then
      raise exception 'Un brouillon ne peut pas être encaissé.' using errcode = '42501';
    end if;
    if new.quote_id is distinct from old.quote_id then
      raise exception 'Le devis d''origine d''une facture ne change pas.' using errcode = '42501';
    end if;
    if new.status = 'sent' and not exists (select 1 from public.invoice_items where invoice_id = old.id) then
      raise exception 'Ajoutez au moins une ligne avant d''émettre le document.' using errcode = '23514';
    end if;
    return new;
  end if;

  -- Document émis : seuls le statut et le lien d'encaissement évoluent.
  if (to_jsonb(new) - 'status' - 'transaction_id' - 'updated_at' - 'subtotal_ht' - 'tax_total' - 'total_ttc')
     <> (to_jsonb(old) - 'status' - 'transaction_id' - 'updated_at' - 'subtotal_ht' - 'tax_total' - 'total_ttc') then
    raise exception 'Un document émis ne se modifie plus : annulez-le et créez-en un nouveau.' using errcode = '42501';
  end if;

  if new.status = old.status then
    if new.transaction_id is distinct from old.transaction_id then
      raise exception 'Le lien d''encaissement ne change que par « Enregistrer le paiement ».' using errcode = '42501';
    end if;
    return new;
  end if;

  if old.type = 'quote' then
    if not (
      (old.status = 'sent' and new.status in ('accepted', 'declined', 'cancelled'))
      or (old.status = 'accepted' and new.status = 'cancelled')
    ) then
      raise exception 'Changement de statut impossible pour un devis.' using errcode = '42501';
    end if;
    if new.status = 'cancelled' and exists (
      select 1 from public.invoices where quote_id = old.id and status <> 'cancelled'
    ) then
      raise exception 'Ce devis a été converti en facture : annulez d''abord la facture.' using errcode = '42501';
    end if;
    return new;
  end if;

  -- Facture émise (sent, ou overdue hérité) → payée ou annulée.
  if new.status = 'cancelled' then
    if new.transaction_id is not null then
      raise exception 'Une facture encaissée ne s''annule pas.' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.status = 'paid' then
    select * into v_tx from public.transactions where id = new.transaction_id;
    select currency into v_account_currency from public.accounts where id = v_tx.account_id;
    if v_tx.id is null or v_tx.type <> 'income' or v_tx.status <> 'approved' or v_tx.reverses_id is not null
       or v_tx.amount <> old.total_ttc or v_account_currency <> old.currency then
      raise exception 'Le paiement doit être une entrée validée du montant TTC, dans la devise de la facture.'
        using errcode = '23514';
    end if;
    return new;
  end if;

  if new.status = 'overdue' and old.status = 'sent' then
    return new;
  end if;

  raise exception 'Changement de statut impossible pour une facture.' using errcode = '42501';
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. Enregistrement d'un brouillon (en-tête + lignes, atomique)
-- -----------------------------------------------------------------------------
-- p_doc   : { type, client_id, currency, issue_date, due_date, notes }
-- p_items : [{ description, quantity, unit_price, tax_rate, discount_rate }, ...]
create function public.save_invoice_draft(p_id uuid, p_doc jsonb, p_items jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := p_id;
begin
  if not public.has_role('admin') then
    raise exception 'Seul le Directeur financier gère les devis et factures.' using errcode = '42501';
  end if;

  if v_id is null then
    insert into public.invoices (type, client_id, currency, issue_date, due_date, notes)
    values (
      (p_doc ->> 'type')::public.invoice_type,
      (p_doc ->> 'client_id')::uuid,
      (p_doc ->> 'currency')::public.currency_code,
      coalesce((p_doc ->> 'issue_date')::date, public.today_mg()),
      (p_doc ->> 'due_date')::date,
      nullif(p_doc ->> 'notes', '')
    )
    returning id into v_id;
  else
    update public.invoices set
      client_id  = (p_doc ->> 'client_id')::uuid,
      currency   = (p_doc ->> 'currency')::public.currency_code,
      issue_date = coalesce((p_doc ->> 'issue_date')::date, issue_date),
      due_date   = (p_doc ->> 'due_date')::date,
      notes      = nullif(p_doc ->> 'notes', '')
    where id = v_id and status = 'draft';
    if not found then
      raise exception 'Seul un brouillon peut être modifié.' using errcode = '42501';
    end if;
    delete from public.invoice_items where invoice_id = v_id;
  end if;

  insert into public.invoice_items (invoice_id, position, description, quantity, unit_price, tax_rate, discount_rate)
  select v_id, (i.ord - 1)::integer, i.item ->> 'description',
         (i.item ->> 'quantity')::numeric, (i.item ->> 'unit_price')::numeric,
         coalesce((i.item ->> 'tax_rate')::numeric, 0), coalesce((i.item ->> 'discount_rate')::numeric, 0)
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) with ordinality as i(item, ord);

  return v_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Conversion d'un devis accepté en facture (un clic)
-- -----------------------------------------------------------------------------
create function public.convert_quote_to_invoice(p_quote_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_quote   public.invoices%rowtype;
  v_number  text;
  v_days    integer;
  v_id      uuid;
begin
  if not public.has_role('admin') then
    raise exception 'Seul le Directeur financier gère les devis et factures.' using errcode = '42501';
  end if;

  select * into v_quote from public.invoices where id = p_quote_id for update;
  if v_quote.id is null or v_quote.type <> 'quote' then
    raise exception 'Devis introuvable.' using errcode = 'P0002';
  end if;
  if v_quote.status <> 'accepted' then
    raise exception 'Seul un devis accepté peut être converti en facture.' using errcode = '23514';
  end if;
  select coalesce(invoice_number, 'brouillon') into v_number
  from public.invoices where quote_id = p_quote_id and status <> 'cancelled';
  if found then
    raise exception 'Ce devis a déjà été converti en facture (%).', v_number using errcode = '23514';
  end if;

  select payment_terms_days into v_days from public.company_settings limit 1;

  insert into public.invoices (type, client_id, currency, issue_date, due_date, notes, quote_id)
  values ('invoice', v_quote.client_id, v_quote.currency, public.today_mg(),
          public.today_mg() + coalesce(v_days, 30), v_quote.notes, v_quote.id)
  returning id into v_id;

  insert into public.invoice_items (invoice_id, position, description, quantity, unit_price, tax_rate, discount_rate)
  select v_id, position, description, quantity, unit_price, tax_rate, discount_rate
  from public.invoice_items where invoice_id = p_quote_id order by position;

  return v_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. Encaissement automatique (« Enregistrer le paiement »)
-- -----------------------------------------------------------------------------
create function public.record_invoice_payment(
  p_invoice_id uuid,
  p_account_id uuid,
  p_payment_date date,
  p_category_id uuid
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

  insert into public.transactions (account_id, category_id, type, amount, status, transaction_date, notes)
  values (p_account_id, p_category_id, 'income', v_inv.total_ttc, 'approved', p_payment_date,
          'Encaissement ' || v_inv.invoice_number || ' — ' || v_client)
  returning id into v_tx;

  update public.invoices set status = 'paid', transaction_id = v_tx where id = p_invoice_id;
  return v_tx;
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. Contre-passation d'un encaissement : la facture redevient « émise »
-- -----------------------------------------------------------------------------
create function public.reopen_invoice_on_reversal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.reverses_id is not null and new.status = 'approved' then
    perform set_config('bloomflow.reopen_invoice', 'on', true);
    update public.invoices set status = 'sent'
    where transaction_id = new.reverses_id and status = 'paid';
    perform set_config('bloomflow.reopen_invoice', 'off', true);
  end if;
  return null;
end;
$$;

create trigger reopen_invoice_on_reversal after insert on public.transactions
  for each row execute function public.reopen_invoice_on_reversal();

-- -----------------------------------------------------------------------------
-- 7. Mentions légales d'Oddity in Bloom (une seule ligne)
-- -----------------------------------------------------------------------------
create table public.company_settings (
  id                   uuid primary key default gen_random_uuid(),
  singleton            boolean not null default true unique check (singleton),
  legal_name           text not null default 'Oddity in Bloom' check (length(trim(legal_name)) > 0),
  address              text,
  phone                text,
  email                text,
  website              text,
  nif                  text,
  stat                 text,
  rcs                  text,
  bank_details         text,   -- banque, RIB / IBAN
  mobile_money         text,   -- numéros MVola, Orange Money, Airtel Money
  invoice_footer       text,   -- conditions de paiement, pénalités, mention TVA
  default_tax_rate     numeric(5, 2) not null default 20 check (default_tax_rate between 0 and 100),
  payment_terms_days   integer not null default 30 check (payment_terms_days between 0 and 365),
  quote_validity_days  integer not null default 30 check (quote_validity_days between 1 and 365),
  updated_at           timestamptz not null default now()
);

insert into public.company_settings (legal_name) values ('Oddity in Bloom');

create trigger set_updated_at before update on public.company_settings
  for each row execute function public.set_updated_at();
create trigger audit after insert or update or delete on public.company_settings
  for each row execute function public.write_audit_log();

alter table public.company_settings enable row level security;
revoke all on public.company_settings from anon;
revoke insert, delete, truncate on public.company_settings from authenticated;

create policy "company_settings: lecture Directeur financier" on public.company_settings
  for select to authenticated using (public.has_role('admin'));
create policy "company_settings: modification Directeur financier" on public.company_settings
  for update to authenticated using (public.has_role('admin')) with check (public.has_role('admin'));

-- -----------------------------------------------------------------------------
-- Droits d'exécution des fonctions
-- -----------------------------------------------------------------------------
revoke all on function public.save_invoice_draft(uuid, jsonb, jsonb) from public, anon;
revoke all on function public.convert_quote_to_invoice(uuid) from public, anon;
revoke all on function public.record_invoice_payment(uuid, uuid, date, uuid) from public, anon;
grant execute on function public.save_invoice_draft(uuid, jsonb, jsonb) to authenticated;
grant execute on function public.convert_quote_to_invoice(uuid) to authenticated;
grant execute on function public.record_invoice_payment(uuid, uuid, date, uuid) to authenticated;
grant execute on function public.today_mg() to authenticated;
