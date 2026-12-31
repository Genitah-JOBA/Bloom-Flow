import "server-only";
import { findDashboardSummary, listExpensesByCategory, listMonthlyFlows } from "@/server/models/dashboard.model";
import { requirePermission } from "@/server/services/session.service";
import { can } from "@/shared/permissions";
import type { DashboardScope } from "@/shared/types/database.types";

/** Loader du tableau de bord (DG, Directeur technique, Directeur financier). */
export async function loadDashboard(months: 6 | 12, scope: DashboardScope = "all") {
  const user = await requirePermission("dashboard.view");
  const [summary, monthly, categories] = await Promise.all([
    findDashboardSummary(scope),
    listMonthlyFlows(months, scope),
    listExpensesByCategory(months, scope),
  ]);
  return {
    user,
    summary,
    monthly,
    categories,
    // Raccourcis affichés selon les droits.
    canApprove: can(user.role, "expenses.approve"),
    canManageInvoices: can(user.role, "invoices.manage"),
  };
}
