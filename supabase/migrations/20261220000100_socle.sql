-- =============================================================================
-- BloomFlow — Phase 1 : socle de la base de données
-- Cahier des charges V1.3 (20/12/2026), sections 2, 3, 4 et 5.
--
-- Contenu :
--   1. Types énumérés
--   2. Tables (profiles, accounts, categories, transactions, clients,
--      invoices, invoice_items, audit_logs) + index
--   3. Fonctions d'aide aux droits (rôle courant)
--   4. Triggers métier : profil à l'inscription, updated_at, machine à états
--      des dépenses, mise à jour atomique des soldes, numérotation et totaux
--      des devis/factures, inaltérabilité comptable
--   5. Journal d'audit immuable
--   6. Row Level Security sur 100 % des tables
--   7. Buckets Storage privés (receipts, documents) et leurs politiques
--
-- Règles transverses :
--   - Tout montant est en NUMERIC(15,2), jamais en flottant.
--   - Les soldes (accounts.balance) ne sont modifiés QUE par trigger.
--   - Une transaction approuvée et une facture payée ne sont jamais
--     modifiées ni supprimées : on régularise par contre-passation.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Types énumérés
-- -----------------------------------------------------------------------------

create type public.user_role as enum ('dg', 'cto', 'admin', 'investor');
comment on type public.user_role is
  'dg = Directeur général, cto = Directeur technique, admin = Directeur financier, investor = Investisseur';

create type public.account_type as enum ('cash', 'bank', 'mobile_money');
create type public.currency_code as enum ('MGA', 'EUR', 'USD');
create type public.category_type as enum ('income', 'expense');
create type public.transaction_type as enum ('income', 'expense', 'transfer');
create type public.transaction_status as enum ('draft', 'pending_approval', 'approved', 'rejected');
create type public.invoice_type as enum ('quote', 'invoice');
create type public.invoice_status as enum (
  'draft',     -- brouillon, modifiable
  'sent',      -- envoyé au client
  'accepted',  -- devis accepté (convertible en facture)
  'declined',  -- devis refusé
  'paid',      -- facture payée (inaltérable)
  'overdue',   -- facture échue
  'cancelled'  -- annulé(e)
);


-- -----------------------------------------------------------------------------
-- 2. Tables
-- -----------------------------------------------------------------------------

-- Profils : un par utilisateur Supabase Auth, créé par trigger à l'inscription.
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null default '',
  email       text not null unique,
  role        public.user_role not null default 'investor',
  department  text,
  is_active   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on column public.profiles.is_active is
  'Un profil inactif n''a accès à rien (RLS). Activé par le Directeur financier.';

-- Comptes de trésorerie : Caisse, Banque, Mobile Money (MVola, Orange Money, Airtel Money).
create table public.accounts (
  id               uuid primary key default gen_random_uuid(),
  name             text not null check (length(trim(name)) > 0),
  type             public.account_type not null,
  currency         public.currency_code not null default 'MGA',
  initial_balance  numeric(15, 2) not null default 0,
  balance          numeric(15, 2) not null default 0,
  is_archived      boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
comment on column public.accounts.balance is
  'Solde courant. Calculé : solde initial + mouvements approuvés. Jamais modifiable depuis l''API.';

-- Catégories (postes budgétaires).
create table public.categories (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (length(trim(name)) > 0),
  type         public.category_type not null,
  color_hex    text not null default '#9A5F2E' check (color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  is_archived  boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (name, type)
);

-- Transactions : entrées, sorties (dépenses) et virements internes.
create table public.transactions (
  id                 uuid primary key default gen_random_uuid(),
  account_id         uuid not null references public.accounts (id) on delete restrict,
  target_account_id  uuid references public.accounts (id) on delete restrict,
  category_id        uuid references public.categories (id) on delete restrict,
  type               public.transaction_type not null,
  amount             numeric(15, 2) not null check (amount > 0),
  status             public.transaction_status not null default 'draft',
  receipt_path       text,
  transaction_date   date not null default current_date,
  notes              text,
  rejection_reason   text,
  reverses_id        uuid unique references public.transactions (id) on delete restrict,
  created_by         uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  approved_by        uuid references public.profiles (id) on delete restrict,
  approved_at        timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),

  -- Pièce justificative obligatoire pour une dépense (sauf contre-passation).
  constraint transactions_receipt_required
    check (type <> 'expense' or receipt_path is not null or reverses_id is not null),
  -- Un virement a un compte cible distinct ; les autres types n'en ont pas.
  constraint transactions_transfer_target
    check ((type = 'transfer') = (target_account_id is not null)),
  constraint transactions_transfer_distinct
    check (target_account_id is null or target_account_id <> account_id),
  -- Entrées et dépenses ont une catégorie ; un virement n'en a pas.
  constraint transactions_category_required
    check ((type = 'transfer') = (category_id is null)),
  -- Un rejet exige un motif.
  constraint transactions_rejection_reason_required
    check (status <> 'rejected' or length(trim(coalesce(rejection_reason, ''))) > 0)
);
comment on column public.transactions.reverses_id is
  'Contre-passation : référence la transaction approuvée annulée par celle-ci (effet inverse sur les soldes).';

create index transactions_account_idx on public.transactions (account_id);
create index transactions_target_account_idx on public.transactions (target_account_id);
create index transactions_category_idx on public.transactions (category_id);
create index transactions_created_by_idx on public.transactions (created_by);
create index transactions_status_idx on public.transactions (status);
create index transactions_date_idx on public.transactions (transaction_date desc);

-- Clients (répertoire, identifiants fiscaux malgaches).
create table public.clients (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (length(trim(name)) > 0),  -- raison sociale
  contact_name  text,                                          -- contact principal
  email         text,
  phone         text,
  address       text,
  nif           text,
  stat          text,
  rcs           text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index clients_name_idx on public.clients using btree (name);

-- Devis et factures.
create table public.invoices (
  id              uuid primary key default gen_random_uuid(),
  client_id       uuid not null references public.clients (id) on delete restrict,
  invoice_number  text not null unique,
  type            public.invoice_type not null,
  status          public.invoice_status not null default 'draft',
  currency        public.currency_code not null default 'MGA',
  issue_date      date not null default current_date,
  due_date        date,
  subtotal_ht     numeric(15, 2) not null default 0,
  tax_total       numeric(15, 2) not null default 0,
  total_ttc       numeric(15, 2) not null default 0,
  quote_id        uuid references public.invoices (id) on delete restrict,
  transaction_id  uuid unique references public.transactions (id) on delete restrict,
  notes           text,
  created_by      uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),

  constraint invoices_due_after_issue check (due_date is null or due_date >= issue_date),
  constraint invoices_quote_is_invoice check (quote_id is null or type = 'invoice'),
  constraint invoices_paid_has_transaction check (status <> 'paid' or transaction_id is not null),
  constraint invoices_status_matches_type check (
    (type = 'quote' and status in ('draft', 'sent', 'accepted', 'declined', 'cancelled'))
    or (type = 'invoice' and status in ('draft', 'sent', 'paid', 'overdue', 'cancelled'))
  )
);
-- Le numéro (DEV-2026-0001, FAC-2026-0001) est attribué par trigger.
alter table public.invoices alter column invoice_number set default '';
create index invoices_client_idx on public.invoices (client_id);
create index invoices_status_idx on public.invoices (status);
create index invoices_due_date_idx on public.invoices (due_date);

-- Lignes de devis/facture. Montants HT par ligne calculés par la base.
create table public.invoice_items (
  id             uuid primary key default gen_random_uuid(),
  invoice_id     uuid not null references public.invoices (id) on delete cascade,
  position       integer not null default 0,
  description    text not null check (length(trim(description)) > 0),
  quantity       numeric(12, 3) not null check (quantity > 0),
  unit_price     numeric(15, 2) not null check (unit_price >= 0),
  tax_rate       numeric(5, 2) not null default 20 check (tax_rate between 0 and 100),
  discount_rate  numeric(5, 2) not null default 0 check (discount_rate between 0 and 100),
  line_total     numeric(15, 2) generated always as
                   (round(quantity * unit_price * (1 - discount_rate / 100), 2)) stored,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
comment on column public.invoice_items.line_total is 'Total HT de la ligne, remise déduite.';
create index invoice_items_invoice_idx on public.invoice_items (invoice_id, position);

-- Compteurs de numérotation séquentielle (inaccessibles depuis l'API).
create table public.invoice_counters (
  type         public.invoice_type not null,
  year         integer not null,
  last_number  integer not null default 0,
  primary key (type, year)
);

-- Journal d'audit immuable.
create table public.audit_logs (
  id            bigint generated always as identity primary key,
  table_name    text not null,
  record_id     uuid,
  action        text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  old_data      jsonb,
  new_data      jsonb,
  performed_by  uuid,
  created_at    timestamptz not null default now()
);
create index audit_logs_record_idx on public.audit_logs (table_name, record_id);
create index audit_logs_created_at_idx on public.audit_logs (created_at desc);


-- -----------------------------------------------------------------------------
-- 3. Fonctions d'aide aux droits
--    SECURITY DEFINER : lisent profiles sans repasser par sa RLS (évite la récursion).
-- -----------------------------------------------------------------------------

-- Rôle de l'utilisateur connecté, ou NULL s'il est inconnu ou inactif.
create function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid() and p.is_active
$$;

create function public.has_role(variadic roles public.user_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_user_role() = any (roles), false)
$$;

-- Vrai quand la requête vient d'un utilisateur de l'API (et non du service_role
-- ou d'une migration) : les contrôles métier ne s'appliquent qu'à ce cas.
create function public.is_api_user()
returns boolean
language sql
stable
set search_path = ''
as $$
  select auth.uid() is not null
$$;


-- -----------------------------------------------------------------------------
-- 4. Triggers métier
-- -----------------------------------------------------------------------------

-- 4.1 updated_at -------------------------------------------------------------
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.accounts
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.categories
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.transactions
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.clients
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.invoices
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.invoice_items
  for each row execute function public.set_updated_at();

-- 4.2 Profil créé automatiquement à l'inscription ------------------------------
-- Le rôle vient de raw_app_meta_data (modifiable seulement côté serveur),
-- JAMAIS de raw_user_meta_data (modifiable par l'utilisateur lui-même).
-- Sans rôle valide, le profil est créé inactif : le Directeur financier l'active.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.user_role;
begin
  begin
    v_role := (new.raw_app_meta_data ->> 'role')::public.user_role;
  exception when invalid_text_representation then
    v_role := null;
  end;

  insert into public.profiles (id, email, full_name, role, is_active)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(new.email, ''), '@', 1)),
    coalesce(v_role, 'investor'),
    v_role is not null
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 4.3 Profils : seul le Directeur financier change un rôle ou un statut -------
create function public.guard_profile_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_api_user() then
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

create trigger guard_profile_update before update on public.profiles
  for each row execute function public.guard_profile_update();

-- 4.4 Comptes : le solde démarre au solde initial, puis n'est jamais saisi ----
create function public.guard_account_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.balance := new.initial_balance;
    return new;
  end if;

  -- UPDATE : la devise et le solde initial sont figés une fois le compte créé,
  -- car des mouvements y sont peut-être déjà rattachés.
  if new.currency <> old.currency or new.initial_balance <> old.initial_balance then
    raise exception 'La devise et le solde initial d''un compte ne sont pas modifiables.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger guard_account_write before insert or update on public.accounts
  for each row execute function public.guard_account_write();

-- 4.5 Transactions : cohérence, machine à états, inaltérabilité ----------------
create function public.guard_transaction_write()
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
      -- Demande de dépense : brouillon ou directement soumise.
      if new.status not in ('draft', 'pending_approval') then
        raise exception 'Une demande de dépense est créée en brouillon ou en attente de validation.'
          using errcode = '42501';
      end if;
    else
      -- Entrées, virements internes et contre-passations : Directeur financier uniquement,
      -- enregistrés directement comme approuvés.
      if v_role is distinct from 'admin' then
        raise exception 'Seul le Directeur financier enregistre les entrées, virements et contre-passations.'
          using errcode = '42501';
      end if;
      new.status := 'approved';
    end if;
  else
    -- UPDATE : transitions autorisées
    --   draft            → draft | pending_approval   (créateur)
    --   pending_approval → approved | rejected        (Directeur financier)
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
      -- Seuls le statut et le motif de rejet changent ; le contenu reste celui soumis.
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

create trigger guard_transaction_write
  before insert or update or delete on public.transactions
  for each row execute function public.guard_transaction_write();

-- 4.6 Soldes : mise à jour atomique quand une transaction devient approuvée ---
-- Une transaction approuvée étant figée, son effet n'est appliqué qu'une fois :
-- à l'insertion (si approuvée) ou au passage pending_approval → approved.
create function public.apply_transaction_to_balances()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sign numeric := case when new.reverses_id is null then 1 else -1 end;
begin
  if new.status <> 'approved' then
    return null;
  end if;
  if tg_op = 'UPDATE' and old.status = 'approved' then
    return null;
  end if;

  case new.type
    when 'income' then
      update public.accounts set balance = balance + v_sign * new.amount where id = new.account_id;
    when 'expense' then
      update public.accounts set balance = balance - v_sign * new.amount where id = new.account_id;
    when 'transfer' then
      update public.accounts set balance = balance - v_sign * new.amount where id = new.account_id;
      update public.accounts set balance = balance + v_sign * new.amount where id = new.target_account_id;
  end case;

  return null;
end;
$$;

create trigger apply_transaction_to_balances
  after insert or update of status on public.transactions
  for each row execute function public.apply_transaction_to_balances();

-- 4.7 Devis/factures : numérotation séquentielle inaltérable -------------------
create function public.assign_invoice_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year   integer := extract(year from new.issue_date)::integer;
  v_number integer;
begin
  if tg_op = 'UPDATE' then
    if new.invoice_number <> old.invoice_number or new.type <> old.type then
      raise exception 'Le numéro et le type d''un devis ou d''une facture sont inaltérables.'
        using errcode = '42501';
    end if;
    return new;
  end if;

  insert into public.invoice_counters as c (type, year, last_number)
  values (new.type, v_year, 1)
  on conflict (type, year) do update set last_number = c.last_number + 1
  returning last_number into v_number;

  new.invoice_number := case new.type when 'quote' then 'DEV' else 'FAC' end
    || '-' || v_year || '-' || lpad(v_number::text, 4, '0');
  return new;
end;
$$;

create trigger assign_invoice_number before insert or update on public.invoices
  for each row execute function public.assign_invoice_number();

-- 4.8 Devis/factures : inaltérabilité (payée = figée ; seul un brouillon se supprime)
create function public.guard_invoice_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then
      raise exception 'Seul un brouillon de devis ou de facture peut être supprimé.' using errcode = '42501';
    end if;
    return old;
  end if;

  if old.status = 'paid' then
    raise exception 'Une facture payée ne peut plus être modifiée.' using errcode = '42501';
  end if;

  -- Les totaux sont recalculés depuis les lignes : on ignore toute saisie directe.
  if pg_trigger_depth() = 1 then
    new.subtotal_ht := old.subtotal_ht;
    new.tax_total := old.tax_total;
    new.total_ttc := old.total_ttc;
  end if;
  return new;
end;
$$;

create trigger guard_invoice_write before update or delete on public.invoices
  for each row execute function public.guard_invoice_write();

-- Totaux à zéro à la création (ils viennent des lignes).
create function public.reset_invoice_totals()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.subtotal_ht := 0;
  new.tax_total := 0;
  new.total_ttc := 0;
  return new;
end;
$$;

create trigger reset_invoice_totals before insert on public.invoices
  for each row execute function public.reset_invoice_totals();

-- 4.9 Lignes : modifiables seulement sur un brouillon ; totaux recalculés ------
create function public.guard_invoice_item_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_status public.invoice_status;
begin
  select status into v_status
  from public.invoices
  where id = coalesce(new.invoice_id, old.invoice_id);

  -- v_status NULL : la facture parente est en cours de suppression (cascade).
  if v_status is not null and v_status <> 'draft' then
    raise exception 'Les lignes ne sont modifiables que sur un brouillon.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.invoice_id <> old.invoice_id then
    raise exception 'Une ligne ne peut pas changer de document.' using errcode = '42501';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger guard_invoice_item_write before insert or update or delete on public.invoice_items
  for each row execute function public.guard_invoice_item_write();

create function public.recompute_invoice_totals()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice_id uuid := coalesce(new.invoice_id, old.invoice_id);
begin
  update public.invoices i
  set subtotal_ht = t.subtotal_ht,
      tax_total   = t.tax_total,
      total_ttc   = t.subtotal_ht + t.tax_total
  from (
    select coalesce(sum(line_total), 0) as subtotal_ht,
           coalesce(sum(round(line_total * tax_rate / 100, 2)), 0) as tax_total
    from public.invoice_items
    where invoice_id = v_invoice_id
  ) t
  where i.id = v_invoice_id;
  return null;
end;
$$;

create trigger recompute_invoice_totals
  after insert or update or delete on public.invoice_items
  for each row execute function public.recompute_invoice_totals();


-- -----------------------------------------------------------------------------
-- 5. Journal d'audit immuable
-- -----------------------------------------------------------------------------

create function public.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
begin
  -- Ignore les mises à jour sans changement réel (hors updated_at).
  if tg_op = 'UPDATE' and (v_old - 'updated_at') = (v_new - 'updated_at') then
    return null;
  end if;

  insert into public.audit_logs (table_name, record_id, action, old_data, new_data, performed_by)
  values (
    tg_table_name,
    (coalesce(v_new, v_old) ->> 'id')::uuid,
    tg_op,
    v_old,
    v_new,
    auth.uid()
  );
  return null;
end;
$$;

create trigger audit after insert or update or delete on public.profiles
  for each row execute function public.write_audit_log();
create trigger audit after insert or update or delete on public.accounts
  for each row execute function public.write_audit_log();
create trigger audit after insert or update or delete on public.categories
  for each row execute function public.write_audit_log();
create trigger audit after insert or update or delete on public.transactions
  for each row execute function public.write_audit_log();
create trigger audit after insert or update or delete on public.clients
  for each row execute function public.write_audit_log();
create trigger audit after insert or update or delete on public.invoices
  for each row execute function public.write_audit_log();
create trigger audit after insert or update or delete on public.invoice_items
  for each row execute function public.write_audit_log();

-- UPDATE, DELETE et TRUNCATE interdits sur le journal, même pour le service_role.
create function public.forbid_audit_log_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Le journal d''audit est en ajout seul : modification et suppression interdites.'
    using errcode = '42501';
end;
$$;

create trigger forbid_audit_log_change before update or delete on public.audit_logs
  for each row execute function public.forbid_audit_log_change();
create trigger forbid_audit_log_truncate before truncate on public.audit_logs
  for each statement execute function public.forbid_audit_log_change();


-- -----------------------------------------------------------------------------
-- 6. Row Level Security (100 % des tables) et privilèges
-- -----------------------------------------------------------------------------

alter table public.profiles         enable row level security;
alter table public.accounts         enable row level security;
alter table public.categories       enable row level security;
alter table public.transactions     enable row level security;
alter table public.clients          enable row level security;
alter table public.invoices         enable row level security;
alter table public.invoice_items    enable row level security;
alter table public.invoice_counters enable row level security;
alter table public.audit_logs       enable row level security;

-- Aucun accès anonyme.
revoke all on all tables in schema public from anon;

-- Privilèges par colonne : ce que l'API peut écrire.
revoke insert, update, delete, truncate on public.profiles from authenticated;
grant update (full_name, department, role, is_active) on public.profiles to authenticated;

revoke update, truncate on public.accounts from authenticated;
grant update (name, type, is_archived) on public.accounts to authenticated;
-- (balance n'est jamais modifiable : seuls les triggers SECURITY DEFINER l'écrivent.)

revoke all on public.invoice_counters from authenticated;
revoke insert, update, delete, truncate on public.audit_logs from authenticated;
revoke truncate on public.transactions, public.invoices, public.invoice_items,
  public.clients, public.categories from authenticated;

-- profiles ---------------------------------------------------------------------
-- Chacun voit son profil ; le Directeur financier et l'Investisseur voient tous les
-- profils (pour afficher l'auteur des transactions dans le journal).
create policy "profiles: lecture" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.has_role('admin', 'investor'));

-- Chacun modifie son nom ; le Directeur financier modifie tous les profils.
-- (Rôle et activation : contrôlés par le trigger guard_profile_update.)
create policy "profiles: modification" on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.has_role('admin'))
  with check (id = auth.uid() or public.has_role('admin'));

-- accounts ---------------------------------------------------------------------
-- Tableau de bord & soldes : DG, Directeur technique, Directeur financier.
create policy "accounts: lecture" on public.accounts
  for select to authenticated
  using (public.has_role('dg', 'cto', 'admin'));

create policy "accounts: création" on public.accounts
  for insert to authenticated
  with check (public.has_role('admin'));

create policy "accounts: modification" on public.accounts
  for update to authenticated
  using (public.has_role('admin'))
  with check (public.has_role('admin'));
-- Pas de suppression : on archive.

-- Libellés des comptes, sans les soldes, pour l'Investisseur (journal en lecture seule).
create view public.account_labels
with (security_invoker = false) as
  select id, name, type, currency, is_archived
  from public.accounts
  where public.current_user_role() is not null;
revoke all on public.account_labels from anon;
grant select on public.account_labels to authenticated;

-- categories -------------------------------------------------------------------
create policy "categories: lecture" on public.categories
  for select to authenticated
  using (public.current_user_role() is not null);

create policy "categories: création" on public.categories
  for insert to authenticated
  with check (public.has_role('admin'));

create policy "categories: modification" on public.categories
  for update to authenticated
  using (public.has_role('admin'))
  with check (public.has_role('admin'));

create policy "categories: suppression" on public.categories
  for delete to authenticated
  using (public.has_role('admin'));

-- transactions -----------------------------------------------------------------
-- DG et Directeur technique : leurs demandes ; Directeur financier : tout ;
-- Investisseur : tout, en lecture seule.
create policy "transactions: lecture" on public.transactions
  for select to authenticated
  using (
    public.has_role('admin', 'investor')
    or (public.has_role('dg', 'cto') and created_by = auth.uid())
  );

create policy "transactions: création" on public.transactions
  for insert to authenticated
  with check (
    public.has_role('dg', 'cto', 'admin')
    and created_by = auth.uid()
  );

-- Le créateur modifie ou soumet ses brouillons.
create policy "transactions: modification d'un brouillon" on public.transactions
  for update to authenticated
  using (status = 'draft' and created_by = auth.uid() and public.has_role('dg', 'cto', 'admin'))
  with check (created_by = auth.uid() and status in ('draft', 'pending_approval'));

-- Le Directeur financier valide ou rejette les demandes en attente.
create policy "transactions: validation" on public.transactions
  for update to authenticated
  using (status = 'pending_approval' and public.has_role('admin'))
  with check (status in ('approved', 'rejected') and public.has_role('admin'));

create policy "transactions: suppression d'un brouillon" on public.transactions
  for delete to authenticated
  using (status = 'draft' and created_by = auth.uid() and public.has_role('dg', 'cto', 'admin'));

-- clients, invoices, invoice_items : Directeur financier uniquement ------------
create policy "clients: Directeur financier" on public.clients
  for all to authenticated
  using (public.has_role('admin'))
  with check (public.has_role('admin'));

create policy "invoices: Directeur financier" on public.invoices
  for all to authenticated
  using (public.has_role('admin'))
  with check (public.has_role('admin'));

create policy "invoice_items: Directeur financier" on public.invoice_items
  for all to authenticated
  using (public.has_role('admin'))
  with check (public.has_role('admin'));

-- audit_logs : lecture par le Directeur financier ; écriture par trigger seulement.
create policy "audit_logs: lecture" on public.audit_logs
  for select to authenticated
  using (public.has_role('admin'));

-- invoice_counters : aucune politique = aucun accès via l'API.


-- -----------------------------------------------------------------------------
-- 7. Stockage : buckets privés
--    receipts  : pièces justificatives (JPG, PNG, PDF ; 5 Mo max)
--                chemin : <uid du déposant>/<fichier>
--    documents : PDF générés (devis, factures, exports)
--    Consultation par URL signée de 60 secondes (côté application).
-- -----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('receipts', 'receipts', false, 5242880, array['image/jpeg', 'image/png', 'application/pdf']),
  ('documents', 'documents', false, 20971520, array['application/pdf'])
on conflict (id) do nothing;

-- receipts : dépôt dans son propre dossier par DG, Directeur technique, Directeur financier.
create policy "receipts: dépôt" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.has_role('dg', 'cto', 'admin')
  );

-- receipts : lecture de ses propres pièces ; le Directeur financier lit tout.
create policy "receipts: lecture" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'receipts'
    and (
      ((storage.foldername(name))[1] = auth.uid()::text and public.current_user_role() is not null)
      or public.has_role('admin')
    )
  );

-- receipts : suppression de ses pièces tant qu'aucune demande soumise ne les utilise.
create policy "receipts: suppression" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.current_user_role() is not null
    and not exists (
      select 1 from public.transactions t
      where t.receipt_path = storage.objects.name and t.status <> 'draft'
    )
  );

-- documents : Directeur financier uniquement.
create policy "documents: Directeur financier" on storage.objects
  for all to authenticated
  using (bucket_id = 'documents' and public.has_role('admin'))
  with check (bucket_id = 'documents' and public.has_role('admin'));
