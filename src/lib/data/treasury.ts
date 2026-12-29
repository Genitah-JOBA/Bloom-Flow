import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type {
  AccountType,
  CategoryType,
  CurrencyCode,
  Tables,
  TransactionStatus,
  TransactionType,
} from "@/lib/supabase/database.types";
import type { JournalFilters } from "@/lib/validation/treasury";

/**
 * Lectures de trésorerie côté serveur. Toutes passent par la session de l'utilisateur :
 * la RLS décide de ce qui est visible (ex. : l'Investisseur ne voit pas les soldes).
 * Appeler ces fonctions depuis un composant placé sous <Suspense>.
 */

export type Account = Tables<"accounts">;
export type Category = Tables<"categories">;
export type AccountLabel = { id: string; name: string; type: AccountType; currency: CurrencyCode; is_archived: boolean };

export type TransactionView = {
  id: string;
  type: TransactionType;
  status: TransactionStatus;
  amount: number;
  currency: CurrencyCode;
  transaction_date: string;
  notes: string | null;
  rejection_reason: string | null;
  receipt_path: string | null;
  reverses_id: string | null;
  reversed_by_id: string | null;
  account: { id: string; name: string } | null;
  target_account: { id: string; name: string } | null;
  category: { id: string; name: string; color_hex: string } | null;
  created_by: { id: string; name: string };
  approved_by: { id: string; name: string } | null;
  approved_at: string | null;
  created_at: string;
};

export const PAGE_SIZE = 50;

/** Comptes avec soldes (DG, Directeur technique, Directeur financier). */
export const getAccounts = cache(async ({ includeArchived = false } = {}): Promise<Account[]> => {
  const supabase = await createClient();
  let query = supabase.from("accounts").select("*").order("is_archived").order("type").order("name");
  if (!includeArchived) query = query.eq("is_archived", false);
  const { data } = await query;
  return data ?? [];
});

/** Libellés des comptes, sans soldes (tous les rôles actifs). */
export const getAccountLabels = cache(async (): Promise<AccountLabel[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("account_labels").select("*").order("name");
  return data ?? [];
});

export const getCategories = cache(
  async ({ type, includeArchived = false }: { type?: CategoryType; includeArchived?: boolean } = {}): Promise<Category[]> => {
    const supabase = await createClient();
    let query = supabase.from("categories").select("*").order("type").order("name");
    if (type) query = query.eq("type", type);
    if (!includeArchived) query = query.eq("is_archived", false);
    const { data } = await query;
    return data ?? [];
  },
);

/** Profils visibles (tous pour le Directeur financier et l'Investisseur, le sien pour les autres). */
export const getProfiles = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, full_name, email, is_active").order("full_name");
  return (data ?? []).map((p) => ({ id: p.id, name: p.full_name || p.email, isActive: p.is_active }));
});

async function lookups() {
  const [labels, categories, profiles] = await Promise.all([
    getAccountLabels(),
    getCategories({ includeArchived: true }),
    getProfiles(),
  ]);
  return {
    account: new Map(labels.map((a) => [a.id, a])),
    category: new Map(categories.map((c) => [c.id, c])),
    profile: new Map(profiles.map((p) => [p.id, p.name])),
  };
}

type TransactionRow = Tables<"transactions">;

function toView(
  row: TransactionRow,
  maps: Awaited<ReturnType<typeof lookups>>,
  reversedBy: Map<string, string>,
): TransactionView {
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
  };
}

async function reversalsOf(ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const supabase = await createClient();
  const { data } = await supabase.from("transactions").select("id, reverses_id").in("reverses_id", ids);
  return new Map((data ?? []).map((r) => [r.reverses_id as string, r.id]));
}

/** Échappe les jokers LIKE d'une recherche saisie par l'utilisateur. */
function likePattern(q: string) {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

/** Journal des opérations, filtré et paginé. */
export async function getTransactions(
  filters: JournalFilters & { createdBy?: string } = {},
): Promise<{ rows: TransactionView[]; total: number; page: number; pageCount: number }> {
  const supabase = await createClient();
  const page = filters.page ?? 1;
  let query = supabase
    .from("transactions")
    .select("*", { count: "exact" })
    .order("transaction_date", { ascending: false })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  if (filters.du) query = query.gte("transaction_date", filters.du);
  if (filters.au) query = query.lte("transaction_date", filters.au);
  if (filters.compte) query = query.or(`account_id.eq.${filters.compte},target_account_id.eq.${filters.compte}`);
  if (filters.categorie) query = query.eq("category_id", filters.categorie);
  if (filters.type) query = query.eq("type", filters.type);
  if (filters.statut) query = query.eq("status", filters.statut);
  const createdBy = filters.createdBy ?? filters.par;
  if (createdBy) query = query.eq("created_by", createdBy);
  if (filters.q) query = query.ilike("notes", likePattern(filters.q));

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

export async function getTransaction(id: string): Promise<TransactionView | null> {
  const supabase = await createClient();
  const [{ data }, maps] = await Promise.all([
    supabase.from("transactions").select("*").eq("id", id).maybeSingle(),
    lookups(),
  ]);
  if (!data) return null;
  return toView(data, maps, await reversalsOf([data.id]));
}

/** File de validation : dépenses en attente, les plus anciennes d'abord. */
export async function getPendingExpenses(): Promise<TransactionView[]> {
  const supabase = await createClient();
  const [{ data }, maps] = await Promise.all([
    supabase
      .from("transactions")
      .select("*")
      .eq("type", "expense")
      .eq("status", "pending_approval")
      .order("created_at", { ascending: true }),
    lookups(),
  ]);
  return (data ?? []).map((r) => toView(r, maps, new Map()));
}

/** Dépenses validées dont le reçu n'a pas encore été joint (hors dépenses contre-passées). */
export async function getMissingReceipts(): Promise<TransactionView[]> {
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
  const { data: reversals } = await supabase
    .from("transactions")
    .select("reverses_id")
    .in("reverses_id", rows.map((r) => r.id));
  const reversed = new Set((reversals ?? []).map((r) => r.reverses_id));
  return rows.filter((r) => !reversed.has(r.id)).map((r) => toView(r, maps, new Map()));
}

/** Demandes de dépense déjà tranchées (validées ou rejetées), la décision la plus récente d'abord. */
export async function getDecidedExpenses(
  status: "approved" | "rejected",
  page = 1,
): Promise<{ rows: TransactionView[]; total: number; page: number; pageCount: number }> {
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
  return {
    rows: rows.map((r) => toView(r, maps, reversedBy)),
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

/** Nombre de demandes par onglet de la page Validation. */
export async function getApprovalCounts() {
  const supabase = await createClient();
  const count = (status: "pending_approval" | "approved" | "rejected") =>
    supabase
      .from("transactions")
      .select("id", { count: "exact", head: true })
      .eq("type", "expense")
      .eq("status", status)
      .is("reverses_id", null)
      .then(({ count }) => count ?? 0);
  const [pending, approved, rejected] = await Promise.all([count("pending_approval"), count("approved"), count("rejected")]);
  return { pending, approved, rejected };
}
