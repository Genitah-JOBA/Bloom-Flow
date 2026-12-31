-- BloomFlow — Tableau de bord : la vue « International » s'affiche en euros
--
-- Ensemble et National restent en ariary. International (comptes et factures en EUR et USD)
-- est exprimé en euros : les montants en euros tels quels, les dollars convertis via les
-- deux taux saisis par le Directeur financier (1 USD = usd_rate Ar, 1 EUR = eur_rate Ar).
-- Les clés JSON « *_mga » gardent leur nom ; « display_currency » donne la devise affichée.
--
-- Ajoute aussi les informations personnelles des collaborateurs (profile_details).

-- 1. Taux vers la devise d'affichage de la zone ---------------------------------------

create function public.dashboard_rate(p_currency public.currency_code, p_scope text)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_scope <> 'international' then public.mga_rate(p_currency)
    when p_currency = 'EUR' then 1::numeric
    else public.mga_rate(p_currency) / nullif(public.mga_rate('EUR'), 0)
  end;
$$;
revoke all on function public.dashboard_rate(public.currency_code, text) from public, anon, authenticated;

-- 2. Indicateurs clés -------------------------------------------------------------------

create or replace function public.dashboard_summary(p_scope text default 'all')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today       date := public.today_mg();
  v_month_start date := date_trunc('month', v_today)::date;
  v_is_admin    boolean := public.has_role('admin');
  v_accounts    jsonb;
  v_missing     jsonb;
  v_result      jsonb;
begin
  if not public.has_role('dg', 'cto', 'admin') then
    raise exception 'Le tableau de bord est réservé au DG, au Directeur technique et au Directeur financier.'
      using errcode = '42501';
  end if;
  perform public.dashboard_check_scope(p_scope);

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', a.id, 'name', a.name, 'type', a.type, 'currency', a.currency,
           'balance', a.balance, 'balance_mga', a.balance * public.dashboard_rate(a.currency, p_scope)
         ) order by a.type, a.name), '[]'::jsonb)
    into v_accounts
    from public.accounts a
   where not a.is_archived and public.dashboard_in_scope(a.currency, p_scope);

  select coalesce(jsonb_agg(distinct c), '[]'::jsonb)
    into v_missing
    from (
      select a.currency as c from public.accounts a where not a.is_archived
      union
      select i.currency from public.invoices i where i.type = 'invoice' and i.status = 'sent'
    ) s
   where public.mga_rate(s.c) is null and public.dashboard_in_scope(s.c, p_scope);

  -- En euros, les dollars ont aussi besoin du taux de l'euro.
  if p_scope = 'international' and public.mga_rate('EUR') is null and not v_missing ? 'EUR' and exists (
       select 1 from public.accounts a where not a.is_archived and a.currency = 'USD'
       union all
       select 1 from public.invoices i where i.type = 'invoice' and i.status = 'sent' and i.currency = 'USD') then
    v_missing := v_missing || '["EUR"]'::jsonb;
  end if;

  select jsonb_build_object(
    'scope', p_scope,
    'display_currency', case when p_scope = 'international' then 'EUR' else 'MGA' end,
    'today', v_today,
    'accounts', v_accounts,
    'missing_rates', v_missing,
    'consolidated_mga', (
      select coalesce(sum(a.balance * public.dashboard_rate(a.currency, p_scope)), 0)
        from public.accounts a
       where not a.is_archived and public.dashboard_rate(a.currency, p_scope) is not null
         and public.dashboard_in_scope(a.currency, p_scope)),
    'month_income_mga', (
      select coalesce(sum(m.signed_amount * public.dashboard_rate(m.currency, p_scope)), 0) from public.dashboard_movements m
       where m.type = 'income' and m.transaction_date between v_month_start and v_today and public.dashboard_rate(m.currency, p_scope) is not null
         and public.dashboard_in_scope(m.currency, p_scope)),
    'month_expense_mga', (
      select coalesce(sum(m.signed_amount * public.dashboard_rate(m.currency, p_scope)), 0) from public.dashboard_movements m
       where m.type = 'expense' and m.transaction_date between v_month_start and v_today and public.dashboard_rate(m.currency, p_scope) is not null
         and public.dashboard_in_scope(m.currency, p_scope)),
    'unpaid', (
      select jsonb_build_object('count', count(*), 'total_mga', coalesce(sum(i.total_ttc * public.dashboard_rate(i.currency, p_scope)), 0))
        from public.invoices i
       where i.type = 'invoice' and i.status = 'sent' and public.dashboard_in_scope(i.currency, p_scope)),
    'overdue', (
      select jsonb_build_object(
        'count', count(*),
        'total_mga', coalesce(sum(i.total_ttc * public.dashboard_rate(i.currency, p_scope)), 0),
        'items', case when v_is_admin then coalesce((
          select jsonb_agg(x order by x->>'due_date')
            from (
              select jsonb_build_object(
                       'id', i2.id, 'invoice_number', i2.invoice_number, 'client', c.name,
                       'total_ttc', i2.total_ttc, 'currency', i2.currency, 'due_date', i2.due_date) as x
                from public.invoices i2
                join public.clients c on c.id = i2.client_id
               where i2.type = 'invoice' and i2.status = 'sent' and i2.due_date < v_today
                 and public.dashboard_in_scope(i2.currency, p_scope)
               order by i2.due_date
               limit 5
            ) top), '[]'::jsonb)
        else '[]'::jsonb end)
        from public.invoices i
       where i.type = 'invoice' and i.status = 'sent' and i.due_date < v_today
         and public.dashboard_in_scope(i.currency, p_scope)),
    'pending', (
      select jsonb_build_object('count', count(*), 'total_mga', coalesce(sum(t.amount * public.dashboard_rate(a.currency, p_scope)), 0))
        from public.transactions t
        join public.accounts a on a.id = t.account_id
       where t.type = 'expense' and t.status = 'pending_approval'
         and public.dashboard_in_scope(a.currency, p_scope))
  ) into v_result;

  return v_result;
end;
$$;

-- 3. Évolution mensuelle -------------------------------------------------------------------

create or replace function public.dashboard_monthly(p_months integer default 12, p_scope text default 'all')
returns table (month date, income numeric, expense numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_last  date := date_trunc('month', public.today_mg())::date;
  v_first date;
begin
  if not public.has_role('dg', 'cto', 'admin') then
    raise exception 'Le tableau de bord est réservé au DG, au Directeur technique et au Directeur financier.'
      using errcode = '42501';
  end if;
  if p_months is null or p_months not between 1 and 24 then
    raise exception 'La période doit compter entre 1 et 24 mois.' using errcode = '22023';
  end if;
  perform public.dashboard_check_scope(p_scope);
  v_first := (v_last - make_interval(months => p_months - 1))::date;

  return query
    select g.m::date,
           coalesce(sum(mv.signed_amount * public.dashboard_rate(mv.currency, p_scope)) filter (where mv.type = 'income'), 0),
           coalesce(sum(mv.signed_amount * public.dashboard_rate(mv.currency, p_scope)) filter (where mv.type = 'expense'), 0)
      from generate_series(v_first, v_last, interval '1 month') as g(m)
      left join public.dashboard_movements mv
        on date_trunc('month', mv.transaction_date) = g.m and public.dashboard_rate(mv.currency, p_scope) is not null
       and public.dashboard_in_scope(mv.currency, p_scope)
     group by g.m
     order by g.m;
end;
$$;

-- 4. Répartition des dépenses par poste ------------------------------------------------

create or replace function public.dashboard_expenses_by_category(p_months integer default 12, p_scope text default 'all')
returns table (category_id uuid, name text, color_hex text, total numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_first date;
begin
  if not public.has_role('dg', 'cto', 'admin') then
    raise exception 'Le tableau de bord est réservé au DG, au Directeur technique et au Directeur financier.'
      using errcode = '42501';
  end if;
  if p_months is null or p_months not between 1 and 24 then
    raise exception 'La période doit compter entre 1 et 24 mois.' using errcode = '22023';
  end if;
  perform public.dashboard_check_scope(p_scope);
  v_first := (date_trunc('month', public.today_mg()) - make_interval(months => p_months - 1))::date;

  return query
    select c.id, c.name, c.color_hex, sum(mv.signed_amount * public.dashboard_rate(mv.currency, p_scope))
      from public.dashboard_movements mv
      join public.categories c on c.id = mv.category_id
     where mv.type = 'expense' and mv.transaction_date >= v_first and public.dashboard_rate(mv.currency, p_scope) is not null
       and public.dashboard_in_scope(mv.currency, p_scope)
     group by c.id, c.name, c.color_hex
    having sum(mv.signed_amount * public.dashboard_rate(mv.currency, p_scope)) > 0
     order by sum(mv.signed_amount * public.dashboard_rate(mv.currency, p_scope)) desc;
end;
$$;


-- 5. Informations personnelles des collaborateurs ---------------------------------------
-- Table séparée de profiles : l'Investisseur lit les profils (noms dans le journal), mais
-- pas ces données personnelles. Lecture et modification : la personne elle-même et le
-- Directeur financier. Chaque changement est tracé dans le journal d'audit.

create table public.profile_details (
  id          uuid primary key references public.profiles (id) on delete cascade,
  last_name   text check (char_length(last_name) <= 80),
  first_name  text check (char_length(first_name) <= 80),
  id_document text check (char_length(id_document) <= 40),
  phone       text check (char_length(phone) <= 30),
  address     text check (char_length(address) <= 300),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.profile_details is 'Nom, prénom, CIN ou passeport, téléphone et adresse d''un collaborateur.';
comment on column public.profile_details.id_document is 'Numéro de CIN ou de passeport.';

create trigger set_updated_at before update on public.profile_details
  for each row execute function public.set_updated_at();
create trigger audit after insert or update or delete on public.profile_details
  for each row execute function public.write_audit_log();

alter table public.profile_details enable row level security;

create policy "profile_details: lecture" on public.profile_details
  for select to authenticated
  using ((id = auth.uid() and public.current_user_role() is not null) or public.has_role('admin'));
create policy "profile_details: création" on public.profile_details
  for insert to authenticated
  with check ((id = auth.uid() and public.current_user_role() is not null) or public.has_role('admin'));
create policy "profile_details: modification" on public.profile_details
  for update to authenticated
  using ((id = auth.uid() and public.current_user_role() is not null) or public.has_role('admin'))
  with check ((id = auth.uid() and public.current_user_role() is not null) or public.has_role('admin'));

revoke all on public.profile_details from anon, authenticated;
grant select on public.profile_details to authenticated;
grant insert (id, last_name, first_name, id_document, phone, address) on public.profile_details to authenticated;
grant update (last_name, first_name, id_document, phone, address) on public.profile_details to authenticated;
