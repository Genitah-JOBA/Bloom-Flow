-- BloomFlow — Phase 4 : tableau de bord (cahier des charges V1.3, Module A)
--
-- Le tableau de bord est ouvert au DG, au Directeur technique et au Directeur financier.
-- Les deux premiers ne lisent que leurs propres transactions et aucune facture (RLS) :
-- les indicateurs passent donc par des fonctions SECURITY DEFINER qui ne renvoient
-- que des agrégats, après avoir vérifié le rôle.
--
-- Multi-devises : le « solde total consolidé en MGA » convertit les comptes EUR et USD
-- avec les taux saisis par le Directeur financier (company_settings). Sans taux, les
-- montants de cette devise sont exclus des totaux et la devise est signalée.
--
-- Sommes : seules les transactions approuvées comptent ; une contre-passation compte
-- en négatif (même type, même montant que l'opération qu'elle annule) ; les virements
-- internes n'entrent ni dans les encaissements ni dans les décaissements.

-- 1. Taux de change -----------------------------------------------------------------

alter table public.company_settings
  add column eur_rate numeric(15, 4) check (eur_rate > 0),
  add column usd_rate numeric(15, 4) check (usd_rate > 0);

comment on column public.company_settings.eur_rate is 'Valeur de 1 EUR en ariary, pour les totaux consolidés.';
comment on column public.company_settings.usd_rate is 'Valeur de 1 USD en ariary, pour les totaux consolidés.';

/** Taux de conversion vers l'ariary (null si le taux n'est pas renseigné). */
create function public.mga_rate(p_currency public.currency_code)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select case p_currency
    when 'MGA' then 1::numeric
    when 'EUR' then (select eur_rate from public.company_settings limit 1)
    when 'USD' then (select usd_rate from public.company_settings limit 1)
  end;
$$;

-- 2. Mouvements approuvés, signés et convertis -------------------------------------
-- Vue interne (non exposée) : une ligne par entrée ou dépense approuvée.

create view public.dashboard_movements
with (security_invoker = false) as
  select
    t.id,
    t.type,
    t.category_id,
    t.transaction_date,
    a.currency,
    (case when t.reverses_id is null then t.amount else -t.amount end) as signed_amount,
    (case when t.reverses_id is null then t.amount else -t.amount end) * public.mga_rate(a.currency) as amount_mga
  from public.transactions t
  join public.accounts a on a.id = t.account_id
  where t.status = 'approved' and t.type in ('income', 'expense');

revoke all on public.dashboard_movements from anon, authenticated;

-- 3. Indicateurs clés ------------------------------------------------------------------

create function public.dashboard_summary()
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

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', a.id, 'name', a.name, 'type', a.type, 'currency', a.currency,
           'balance', a.balance, 'balance_mga', a.balance * public.mga_rate(a.currency)
         ) order by a.type, a.name), '[]'::jsonb)
    into v_accounts
    from public.accounts a
   where not a.is_archived;

  -- Devises utilisées (comptes actifs ou factures en cours) sans taux de conversion.
  select coalesce(jsonb_agg(distinct c), '[]'::jsonb)
    into v_missing
    from (
      select a.currency as c from public.accounts a where not a.is_archived
      union
      select i.currency from public.invoices i where i.type = 'invoice' and i.status = 'sent'
    ) s
   where public.mga_rate(s.c) is null;

  select jsonb_build_object(
    'today', v_today,
    'accounts', v_accounts,
    'missing_rates', v_missing,
    'consolidated_mga', (
      select coalesce(sum(a.balance * public.mga_rate(a.currency)), 0)
        from public.accounts a
       where not a.is_archived and public.mga_rate(a.currency) is not null),
    'month_income_mga', (
      select coalesce(sum(m.amount_mga), 0) from public.dashboard_movements m
       where m.type = 'income' and m.transaction_date between v_month_start and v_today and m.amount_mga is not null),
    'month_expense_mga', (
      select coalesce(sum(m.amount_mga), 0) from public.dashboard_movements m
       where m.type = 'expense' and m.transaction_date between v_month_start and v_today and m.amount_mga is not null),
    'unpaid', (
      select jsonb_build_object('count', count(*), 'total_mga', coalesce(sum(i.total_ttc * public.mga_rate(i.currency)), 0))
        from public.invoices i
       where i.type = 'invoice' and i.status = 'sent'),
    'overdue', (
      select jsonb_build_object(
        'count', count(*),
        'total_mga', coalesce(sum(i.total_ttc * public.mga_rate(i.currency)), 0),
        -- Le détail (numéro, client) n'est montré qu'au Directeur financier, seul à gérer les factures.
        'items', case when v_is_admin then coalesce((
          select jsonb_agg(x order by x->>'due_date')
            from (
              select jsonb_build_object(
                       'id', i2.id, 'invoice_number', i2.invoice_number, 'client', c.name,
                       'total_ttc', i2.total_ttc, 'currency', i2.currency, 'due_date', i2.due_date) as x
                from public.invoices i2
                join public.clients c on c.id = i2.client_id
               where i2.type = 'invoice' and i2.status = 'sent' and i2.due_date < v_today
               order by i2.due_date
               limit 5
            ) top), '[]'::jsonb)
        else '[]'::jsonb end)
        from public.invoices i
       where i.type = 'invoice' and i.status = 'sent' and i.due_date < v_today),
    'pending', (
      select jsonb_build_object('count', count(*), 'total_mga', coalesce(sum(t.amount * public.mga_rate(a.currency)), 0))
        from public.transactions t
        join public.accounts a on a.id = t.account_id
       where t.type = 'expense' and t.status = 'pending_approval')
  ) into v_result;

  return v_result;
end;
$$;

-- 4. Évolution mensuelle : entrées vs sorties ------------------------------------------

create function public.dashboard_monthly(p_months integer default 12)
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
  v_first := (v_last - make_interval(months => p_months - 1))::date;

  return query
    select g.m::date,
           coalesce(sum(mv.amount_mga) filter (where mv.type = 'income'), 0),
           coalesce(sum(mv.amount_mga) filter (where mv.type = 'expense'), 0)
      from generate_series(v_first, v_last, interval '1 month') as g(m)
      left join public.dashboard_movements mv
        on date_trunc('month', mv.transaction_date) = g.m and mv.amount_mga is not null
     group by g.m
     order by g.m;
end;
$$;

-- 5. Répartition des dépenses par poste ----------------------------------------------

create function public.dashboard_expenses_by_category(p_months integer default 12)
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
  v_first := (date_trunc('month', public.today_mg()) - make_interval(months => p_months - 1))::date;

  return query
    select c.id, c.name, c.color_hex, sum(mv.amount_mga)
      from public.dashboard_movements mv
      join public.categories c on c.id = mv.category_id
     where mv.type = 'expense' and mv.transaction_date >= v_first and mv.amount_mga is not null
     group by c.id, c.name, c.color_hex
    having sum(mv.amount_mga) > 0
     order by sum(mv.amount_mga) desc;
end;
$$;

-- 6. Droits ------------------------------------------------------------------------------

revoke all on function public.mga_rate(public.currency_code) from public, anon, authenticated;
revoke all on function public.dashboard_summary() from public, anon;
revoke all on function public.dashboard_monthly(integer) from public, anon;
revoke all on function public.dashboard_expenses_by_category(integer) from public, anon;
grant execute on function public.dashboard_summary() to authenticated;
grant execute on function public.dashboard_monthly(integer) to authenticated;
grant execute on function public.dashboard_expenses_by_category(integer) to authenticated;
