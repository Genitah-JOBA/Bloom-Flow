import "server-only";
import { createClient } from "@/server/db/supabase";
import type { Tables, TablesInsert, TablesUpdate, TransactionStatus } from "@/shared/types/database.types";
import type { Paginated, TransactionView } from "@/shared/types/domain";
import type { JournalFilters } from "@/shared/validation/treasury";
import { listAccountLabels } from "./account.model";
import { listCategories } from "./category.model";
import { listProfiles } from "./profile.model";
import { failure, likePattern, success, type Result } from "./result";

/**
 * Model « transactions » : entrées, dépenses, virements et contre-passations.
 * Toutes les requêtes passent par la session de l'utilisateur ; la RLS et les triggers
 * appliquent les règles (soldes, machine à états, inaltérabilité).
 */

export const PAGE_SIZE = 50;

type TransactionRow = Tables<"transactions">;

// --- Lectures -----------------------------------------------------------------------

async function lookups() {
  const [labels, categories, profiles] = await Promise.all([
    listAccountLabels(),
    listCategories({ includeArchived: true }),
    listProfiles(),
  ]);
  return {
    account: new Map(labels.map((a) => [a.id, a])),
    category: new Map(categories.map((c) => [c.id, c])),
    profile: new Map(profiles.map((p) => [p.id, p.name])),
  };
}

function toView(row: TransactionRow, maps: Awaited<ReturnType<typeof lookups>>, reversedBy: Map<string, string>): TransactionView {
  const account = maps.account.get(row.account_id);
  const target = row.target_account_id ? maps.account.get(row.target_account_id) : undefined;
  const category = row.category_id ? maps.category.get(row.category_id) : undefined;
  return {
    id: row.id,
    type: row.type,
    status: row.status,
    amount: Number(row.amount),
    currency: account?.currency ?? "MGA",
    transaction_date: row.transaction_date,
    notes: row.notes,
    rejection_reason: row.rejection_reason,
    receipt_path: row.receipt_path,
    reverses_id: row.reverses_id,
    reversed_by_id: reversedBy.get(row.id) ?? null,
    account: account ? { id: account.id, name: account.name } : null,
    target_account: target ? { id: target.id, name: target.name } : null,
    category: category ? { id: category.id, name: category.name, color_hex: category.color_hex } : null,
    created_by: { id: row.created_by, name: maps.profile.get(row.created_by) ?? "Collaborateur" },
    approved_by: row.approved_by ? { id: row.approved_by, name: maps.profile.get(row.approved_by) ?? "Collaborateur" } : null,
    approved_at: row.approved_at,
    created_at: row.created_at,
    // Avant la migration 000900, la colonne n'existe pas : on déduit le flux du type.
    flow: row.flow ?? (row.type === "income" ? "external" : "internal"),
    payment: {
      name: row.payer_name ?? null,
      phone: row.payer_phone ?? null,
      bank: row.payer_bank ?? null,
      account: row.payer_account ?? null,
      sentOn: row.sent_on ?? null,
    },
  };
}

async function reversalsOf(ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const supabase = await createClient();
  const { data } = await supabase.from("transactions").select("id, reverses_id").in("reverses_id", ids);
  return new Map((data ?? []).map((r) => [r.reverses_id as string, r.id]));
}

type JournalQuery = JournalFilters & { createdBy?: string };

/** Requête du journal avec ses filtres (sans pagination). Pas de await : le constructeur exécuterait la requête. */
function journalQuery(supabase: Awaited<ReturnType<typeof createClient>>, filters: JournalQuery) {
  let query = supabase
    .from("transactions")
    .select("*", { count: "exact" })
    .order("transaction_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (filters.du) query = query.gte("transaction_date", filters.du);
  if (filters.au) query = query.lte("transaction_date", filters.au);
  if (filters.compte) query = query.or(`account_id.eq.${filters.compte},target_account_id.eq.${filters.compte}`);
  if (filters.categorie) query = query.eq("category_id", filters.categorie);
  if (filters.type) query = query.eq("type", filters.type);
  if (filters.flux) query = query.eq("flow", filters.flux === "interne" ? "internal" : "external");
  if (filters.statut) query = query.eq("status", filters.statut);
  const createdBy = filters.createdBy ?? filters.par;
  if (createdBy) query = query.eq("created_by", createdBy);
  if (filters.q) query = query.ilike("notes", likePattern(filters.q));
  return query;
}

/** Journal des opérations, filtré et paginé. */
export async function listTransactions(filters: JournalQuery = {}): Promise<Paginated<TransactionView>> {
  const page = filters.page ?? 1;
  const query = journalQuery(await createClient(), filters).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  const [{ data, count }, maps] = await Promise.all([query, lookups()]);
  const rows = data ?? [];
  const reversedBy = await reversalsOf(rows.map((r) => r.id));
  const total = count ?? rows.length;
  return {
    rows: rows.map((r) => toView(r, maps, reversedBy)),
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

/** Limite d'un export (au-delà, l'utilisateur affine ses filtres). */
export const EXPORT_LIMIT = 5000;

/** Toute la sélection filtrée, pour les exports comptables (au plus EXPORT_LIMIT lignes). */
export async function listTransactionsForExport(filters: JournalQuery = {}): Promise<{ rows: TransactionView[]; total: number }> {
  const query = journalQuery(await createClient(), filters).range(0, EXPORT_LIMIT - 1);
  const [{ data, count }, maps] = await Promise.all([query, lookups()]);
  const rows = data ?? [];
  // Requête « in » par paquets : l'URL de PostgREST a une longueur limitée.
  const reversedBy = new Map<string, string>();
  for (let i = 0; i < rows.length; i += 200) {
    for (const [k, v] of await reversalsOf(rows.slice(i, i + 200).map((r) => r.id))) reversedBy.set(k, v);
  }
  return { rows: rows.map((r) => toView(r, maps, reversedBy)), total: count ?? rows.length };
}

export async function findTransaction(id: string): Promise<TransactionView | null> {
  const supabase = await createClient();
  const [{ data }, maps] = await Promise.all([supabase.from("transactions").select("*").eq("id", id).maybeSingle(), lookups()]);
  if (!data) return null;
  return toView(data, maps, await reversalsOf([data.id]));
}

/** Ligne brute (pour la contre-passation). */
export async function findTransactionRow(id: string): Promise<TransactionRow | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("transactions").select("*").eq("id", id).maybeSingle();
  return data;
}

/** File de validation : dépenses en attente, les plus anciennes d'abord. */
export async function listPendingExpenses(): Promise<TransactionView[]> {
  const supabase = await createClient();
  const [{ data }, maps] = await Promise.all([
    supabase.from("transactions").select("*").eq("type", "expense").eq("status", "pending_approval").order("created_at", { ascending: true }),
    lookups(),
  ]);
  return (data ?? []).map((r) => toView(r, maps, new Map()));
}

/** Dépenses validées dont le reçu n'a pas encore été joint (hors dépenses contre-passées). */
export async function listMissingReceipts(): Promise<TransactionView[]> {
  const supabase = await createClient();
  const [{ data }, maps] = await Promise.all([
    supabase
      .from("transactions")
      .select("*")
      .eq("type", "expense")
      .eq("status", "approved")
      .is("receipt_path", null)
      .is("reverses_id", null)
      .order("approved_at", { ascending: true }),
    lookups(),
  ]);
  const rows = data ?? [];
  if (!rows.length) return [];
  const { data: reversals } = await supabase.from("transactions").select("reverses_id").in("reverses_id", rows.map((r) => r.id));
  const reversed = new Set((reversals ?? []).map((r) => r.reverses_id));
  return rows.filter((r) => !reversed.has(r.id)).map((r) => toView(r, maps, new Map()));
}

/** Demandes de dépense déjà tranchées (validées ou rejetées), la décision la plus récente d'abord. */
export async function listDecidedExpenses(status: "approved" | "rejected", page = 1): Promise<Paginated<TransactionView>> {
  const supabase = await createClient();
  const [{ data, count }, maps] = await Promise.all([
    supabase
      .from("transactions")
      .select("*", { count: "exact" })
      .eq("type", "expense")
      .eq("status", status)
      .is("reverses_id", null)
      .order("approved_at", { ascending: false })
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    lookups(),
  ]);
  const rows = data ?? [];
  const reversedBy = await reversalsOf(rows.map((r) => r.id));
  const total = count ?? rows.length;
  return { rows: rows.map((r) => toView(r, maps, reversedBy)), total, page, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

/** Nombre de demandes de dépense par statut (hors contre-passations). */
export async function countExpenses(status: "pending_approval" | "approved" | "rejected"): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase
    .from("transactions")
    .select("id", { count: "exact", head: true })
    .eq("type", "expense")
    .eq("status", status)
    .is("reverses_id", null);
  return count ?? 0;
}

/** Dépenses validées d'un demandeur dont le reçu manque encore. */
export async function countMissingReceiptsOf(userId: string): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase
    .from("transactions")
    .select("id", { count: "exact", head: true })
    .eq("type", "expense")
    .eq("status", "approved")
    .is("receipt_path", null)
    .is("reverses_id", null)
    .eq("created_by", userId);
  return count ?? 0;
}

export async function findReceiptPath(id: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("transactions").select("receipt_path").eq("id", id).maybeSingle();
  return data?.receipt_path ?? null;
}

export async function isReceiptInUse(path: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.from("transactions").select("id").eq("receipt_path", path).limit(1);
  return !!data?.length;
}

// --- Écritures ----------------------------------------------------------------------

export async function insertTransaction(values: TablesInsert<"transactions">): Promise<Result<string>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("transactions").insert(values).select("id").single();
  return error || !data ? failure(error) : success(data.id);
}

/**
 * Met à jour une transaction seulement si elle est encore dans le statut attendu
 * (verrou optimiste). `stale` est le message renvoyé si plus aucune ligne ne correspond.
 */
async function updateWhere(
  id: string,
  expected: { status: TransactionStatus; receiptMissing?: boolean },
  changes: TablesUpdate<"transactions">,
  stale: string,
): Promise<Result> {
  const supabase = await createClient();
  let query = supabase.from("transactions").update(changes).eq("id", id).eq("status", expected.status);
  if (expected.receiptMissing) query = query.is("receipt_path", null);
  const { data, error } = await query.select("id");
  if (error) return failure(error);
  if (!data?.length) return failure(stale);
  return success(null);
}

export const updateExpenseDraft = (id: string, changes: TablesUpdate<"transactions">) =>
  updateWhere(id, { status: "draft" }, changes, "Cette demande n'est plus modifiable.");

export const submitExpenseDraft = (id: string) =>
  updateWhere(id, { status: "draft" }, { status: "pending_approval" }, "Cette demande n'est plus un brouillon.");

export const attachReceiptTo = (id: string, receiptPath: string) =>
  updateWhere(id, { status: "approved", receiptMissing: true }, { receipt_path: receiptPath }, "Le justificatif de cette dépense a déjà été joint.");

export const approvePendingExpense = (id: string) =>
  updateWhere(id, { status: "pending_approval" }, { status: "approved" }, "Cette demande n'est plus en attente de validation.");

export const rejectPendingExpense = (id: string, reason: string) =>
  updateWhere(
    id,
    { status: "pending_approval" },
    { status: "rejected", rejection_reason: reason },
    "Cette demande n'est plus en attente de validation.",
  );

/** Supprime un brouillon de dépense ; renvoie le chemin de son justificatif éventuel. */
export async function deleteExpenseDraft(id: string): Promise<Result<string | null>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("transactions").delete().eq("id", id).eq("status", "draft").select("receipt_path");
  if (error) return failure(error);
  if (!data?.length) return failure("Seul un brouillon peut être supprimé.");
  return success(data[0]?.receipt_path ?? null);
}
