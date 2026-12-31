import "server-only";
import { listAccounts } from "@/server/models/account.model";
import {
  countExpenses,
  listDecidedExpenses,
  listMissingReceipts,
  listPendingExpenses,
} from "@/server/models/transaction.model";
import { requirePermission } from "@/server/services/session.service";

/** Loaders de la page Validation (Directeur financier). */

export async function loadApprovalCounts() {
  await requirePermission("expenses.approve");
  const [pending, approved, rejected] = await Promise.all([
    countExpenses("pending_approval"),
    countExpenses("approved"),
    countExpenses("rejected"),
  ]);
  return { pending, approved, rejected };
}

/** File d'attente + soldes des comptes (pour signaler un solde insuffisant). */
export async function loadApprovalQueue() {
  await requirePermission("expenses.approve");
  const [pending, accounts] = await Promise.all([listPendingExpenses(), listAccounts({ includeArchived: true })]);
  return { pending, accounts };
}

/** Demandes tranchées ; pour les validées, aussi celles dont le reçu manque. */
export async function loadDecidedExpenses(status: "approved" | "rejected", page: number, missingOnly: boolean) {
  await requirePermission("expenses.approve");
  const [result, missing] = await Promise.all([
    missingOnly ? null : listDecidedExpenses(status, page),
    status === "approved" ? listMissingReceipts() : null,
  ]);
  return { result, missing };
}
