-- BloomFlow — Tableau de bord : vues « Ensemble », « National » et « International »
--
-- National      = comptes et factures en ariary (MGA).
-- International = comptes et factures en devises (EUR, USD), convertis en ariary au taux
--                 saisi par le Directeur financier.
-- Ensemble      = tout (comportement de la migration 20261231000300).
--
-- Les trois fonctions reçoivent un paramètre p_scope ('all' par défaut) : un appel sans
-- argument renvoie donc exactement la même chose qu'avant.

-- 1. Appartenance d'une devise à une zone -------------------------------------------------

create function public.dashboard_in_scope(p_currency public.currency_code, p_scope text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case p_scope
    when 'national' then p_currency = 'MGA'
    when 'international' then p_currency <> 'MGA'
    else true
  end;
$$;

create function public.dashboard_check_scope(p_scope text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_scope is null or p_scope not in ('all', 'national', 'international') then
    raise exception 'Zone inconnue : choisissez all, national ou international.' using errcode = '22023';
  end if;
end;
$$;

-- 2. Indicateurs clés -------------------------------------------------------------------

drop function public.dashboard_summary();

create function public.dashboard_summary(p_scope text default 'all')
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
           'balance', a.balance, 'balance_mga', a.balance * public.mga_rate(a.currency)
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

  select jsonb_build_object(
    'scope', p_scope,
    'today', v_today,
    'accounts', v_accounts,
    'missing_rates', v_missing,
    'consolidated_mga', (
      select coalesce(sum(a.balance * public.mga_rate(a.currency)), 0)
        from public.accounts a
       where not a.is_archived and public.mga_rate(a.currency) is not null
         and public.dashboard_in_scope(a.currency, p_scope)),
    'month_income_mga', (
      select coalesce(sum(m.amount_mga), 0) from public.dashboard_movements m
       where m.type = 'income' and m.transaction_date between v_month_start and v_today and m.amount_mga is not null
         and public.dashboard_in_scope(m.currency, p_scope)),
    'month_expense_mga', (
      select coalesce(sum(m.amount_mga), 0) from public.dashboard_movements m
       where m.type = 'expense' and m.transaction_date between v_month_start and v_today and m.amount_mga is not null
         and public.dashboard_in_scope(m.currency, p_scope)),
    'unpaid', (
      select jsonb_build_object('count', count(*), 'total_mga', coalesce(sum(i.total_ttc * public.mga_rate(i.currency)), 0))
        from public.invoices i
       where i.type = 'invoice' and i.status = 'sent' and public.dashboard_in_scope(i.currency, p_scope)),
    'overdue', (
      select jsonb_build_object(
        'count', count(*),
        'total_mga', coalesce(sum(i.total_ttc * public.mga_rate(i.currency)), 0),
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
      select jsonb_build_object('count', count(*), 'total_mga', coalesce(sum(t.amount * public.mga_rate(a.currency)), 0))
        from public.transactions t
        join public.accounts a on a.id = t.account_id
       where t.type = 'expense' and t.status = 'pending_approval'
         and public.dashboard_in_scope(a.currency, p_scope))
  ) into v_result;

  return v_result;
end;
$$;

-- 3. Évolution mensuelle -------------------------------------------------------------------

drop function public.dashboard_monthly(integer);

create function public.dashboard_monthly(p_months integer default 12, p_scope text default 'all')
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
           coalesce(sum(mv.amount_mga) filter (where mv.type = 'income'), 0),
           coalesce(sum(mv.amount_mga) filter (where mv.type = 'expense'), 0)
      from generate_series(v_first, v_last, interval '1 month') as g(m)
      left join public.dashboard_movements mv
        on date_trunc('month', mv.transaction_date) = g.m and mv.amount_mga is not null
       and public.dashboard_in_scope(mv.currency, p_scope)
     group by g.m
     order by g.m;
end;
$$;

-- 4. Répartition des dépenses par poste ------------------------------------------------

drop function public.dashboard_expenses_by_category(integer);

create function public.dashboard_expenses_by_category(p_months integer default 12, p_scope text default 'all')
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
    select c.id, c.name, c.color_hex, sum(mv.amount_mga)
      from public.dashboard_movements mv
      join public.categories c on c.id = mv.category_id
     where mv.type = 'expense' and mv.transaction_date >= v_first and mv.amount_mga is not null
       and public.dashboard_in_scope(mv.currency, p_scope)
     group by c.id, c.name, c.color_hex
    having sum(mv.amount_mga) > 0
     order by sum(mv.amount_mga) desc;
end;
$$;

-- 5. Droits ------------------------------------------------------------------------------

revoke all on function public.dashboard_in_scope(public.currency_code, text) from public, anon, authenticated;
revoke all on function public.dashboard_check_scope(text) from public, anon, authenticated;
revoke all on function public.dashboard_summary(text) from public, anon;
revoke all on function public.dashboard_monthly(integer, text) from public, anon;
revoke all on function public.dashboard_expenses_by_category(integer, text) from public, anon;
grant execute on function public.dashboard_summary(text) to authenticated;
grant execute on function public.dashboard_monthly(integer, text) to authenticated;
grant execute on function public.dashboard_expenses_by_category(integer, text) to authenticated;
