-- Tableau de bord : bandeau « taux de change manquant » plus juste.
-- Un taux n'est signalé que s'il manque pour convertir vers la devise de la zone :
--   Ensemble / National (ariary) : taux de chaque devise étrangère vers l'ariary ;
--   International (euros)        : les euros n'ont besoin d'aucun taux ; les dollars
--                                  ont besoin du taux USD et du taux EUR.
-- Avant, la vue International signalait à tort l'euro manquant alors que les comptes
-- en euros étaient bien comptés.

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
   where public.dashboard_rate(s.c, p_scope) is null and public.dashboard_in_scope(s.c, p_scope);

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
