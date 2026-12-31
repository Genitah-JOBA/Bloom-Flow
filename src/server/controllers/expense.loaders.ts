import "server-only";
import { listAccounts } from "@/server/models/account.model";
import { listCategories } from "@/server/models/category.model";
import { findTransaction, listTransactions } from "@/server/models/transaction.model";
import { requirePermission } from "@/server/services/session.service";
import { isUuid } from "./form";

/** Loaders des demandes de dépense (« Mes demandes »). */

export async function loadMyExpenses() {
  const user = await requirePermission("expenses.submit");
  const { rows } = await listTransactions({ type: "expense", createdBy: user.id });
  return rows;
}

/** Formulaire de demande : comptes actifs et catégories de dépense. */
export async function loadExpenseForm() {
  const user = await requirePermission("expenses.submit");
  const [accounts, categories] = await Promise.all([listAccounts(), listCategories({ type: "expense" })]);
  return { user, accounts, categories };
}

/** Une demande de son auteur ; pour un brouillon, aussi les listes du formulaire. Null si introuvable. */
export async function loadMyExpense(id: string) {
  const user = await requirePermission("expenses.submit");
  const transaction = isUuid(id) ? await findTransaction(id) : null;
  if (!transaction || transaction.type !== "expense" || transaction.created_by.id !== user.id) return null;
  if (transaction.status !== "draft") return { user, transaction, form: null };
  const [accounts, categories] = await Promise.all([listAccounts(), listCategories({ type: "expense" })]);
  return { user, transaction, form: { accounts, categories } };
}
