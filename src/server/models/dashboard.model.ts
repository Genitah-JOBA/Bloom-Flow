import "server-only";
import { createClient } from "@/server/db/supabase";
import type { DashboardScope } from "@/shared/types/database.types";
import type { CategoryShare, DashboardSummary, MonthlyPoint } from "@/shared/types/domain";

/**
 * Model « tableau de bord » : agrégats calculés par la base (fonctions SECURITY DEFINER
 * qui vérifient le rôle). Les montants sont convertis en ariary avec les taux de l'entreprise.
 */

const num = (v: unknown) => Number(v ?? 0);

export async function findDashboardSummary(scope: DashboardScope = "all"): Promise<DashboardSummary | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("dashboard_summary", { p_scope: scope });
  if (error || !data) return null;
  const s = data as unknown as DashboardSummary;
  // PostgREST renvoie les NUMERIC du JSON tels quels : on normalise en nombres.
  return {
    ...s,
    display_currency: s.display_currency === "EUR" ? "EUR" : "MGA",
    consolidated_mga: num(s.consolidated_mga),
    month_income_mga: num(s.month_income_mga),
    month_expense_mga: num(s.month_expense_mga),
    unpaid: { count: num(s.unpaid.count), total_mga: num(s.unpaid.total_mga) },
    pending: { count: num(s.pending.count), total_mga: num(s.pending.total_mga) },
    overdue: {
      count: num(s.overdue.count),
      total_mga: num(s.overdue.total_mga),
      items: s.overdue.items.map((i) => ({ ...i, total_ttc: num(i.total_ttc) })),
    },
    accounts: s.accounts.map((a) => ({
      ...a,
      balance: num(a.balance),
      balance_mga: a.balance_mga === null ? null : num(a.balance_mga),
    })),
  };
}

export async function listMonthlyFlows(months: number, scope: DashboardScope = "all"): Promise<MonthlyPoint[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("dashboard_monthly", { p_months: months, p_scope: scope });
  return (data ?? []).map((r) => ({ month: r.month, income: num(r.income), expense: num(r.expense) }));
}

export async function listExpensesByCategory(months: number, scope: DashboardScope = "all"): Promise<CategoryShare[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("dashboard_expenses_by_category", { p_months: months, p_scope: scope });
  return (data ?? []).map((r) => ({ ...r, total: num(r.total) }));
}
