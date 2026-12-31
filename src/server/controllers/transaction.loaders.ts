import "server-only";
import { listAccountLabels, listAccounts } from "@/server/models/account.model";
import { listCategories } from "@/server/models/category.model";
import { listProfiles } from "@/server/models/profile.model";
import { findTransaction, listTransactions } from "@/server/models/transaction.model";
import { requirePermission, requireUser } from "@/server/services/session.service";
import { can } from "@/shared/permissions";
import { journalFiltersSchema } from "@/shared/validation/treasury";
import { isUuid } from "./form";

/** Loaders du journal des transactions et des saisies du Directeur financier. */

const single = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v || undefined);

/** Journal filtré : null si le rôle n'y a pas accès. */
export async function loadJournal(raw: Record<string, string | string[] | undefined>) {
  const user = await requireUser();
  if (!can(user.role, "transactions.viewAll") && !can(user.role, "transactions.viewOwn")) return null;
  const filters = journalFiltersSchema.parse(Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, single(v)])));
  const seesAll = can(user.role, "transactions.viewAll");
  const [result, accounts, categories, profiles] = await Promise.all([
    listTransactions(filters),
    listAccountLabels(),
    listCategories({ includeArchived: true }),
    seesAll ? listProfiles() : Promise.resolve([]),
  ]);
  return { user, filters, seesAll, ...result, accounts, categories, profiles };
}

/** Détail d'une transaction et actions permises ; null si introuvable ou interdite. */
export async function loadTransaction(id: string) {
  const user = await requireUser();
  if (!can(user.role, "transactions.viewAll") && !can(user.role, "transactions.viewOwn")) return null;
  const transaction = isUuid(id) ? await findTransaction(id) : null;
  if (!transaction) return null;
  return {
    user,
    transaction,
    canReverse:
      can(user.role, "treasury.record") &&
      transaction.status === "approved" &&
      !transaction.reverses_id &&
      !transaction.reversed_by_id,
    canApprove: can(user.role, "expenses.approve") && transaction.status === "pending_approval",
  };
}

export async function loadIncomeForm() {
  await requirePermission("treasury.record");
  const [accounts, categories] = await Promise.all([listAccounts(), listCategories({ type: "income" })]);
  return { accounts, categories };
}

export async function loadTransferForm() {
  await requirePermission("treasury.record");
  return listAccounts();
}
