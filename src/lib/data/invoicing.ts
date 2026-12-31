import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { InvoiceStatus, InvoiceType, Tables } from "@/lib/supabase/database.types";

/**
 * Lectures de la facturation (Phase 3). La RLS limite tout au Directeur financier :
 * les pages appellent requirePermission("invoices.manage") avant ces fonctions.
 */

export type Client = Tables<"clients">;
export type InvoiceRow = Tables<"invoices">;
export type InvoiceItem = Tables<"invoice_items">;
export type CompanySettings = Tables<"company_settings">;

export type InvoiceListItem = InvoiceRow & { client: { id: string; name: string } | null };

export type InvoiceDetail = InvoiceRow & {
  client: Client;
  items: InvoiceItem[];
  /** Devis d'origine (pour une facture). */
  quote: { id: string; invoice_number: string | null } | null;
  /** Facture issue de ce devis (hors annulées). */
  converted: { id: string; invoice_number: string | null; status: InvoiceStatus } | null;
  /** Encaissement lié (facture payée). */
  payment: { id: string; transaction_date: string; account_name: string } | null;
};

function likePattern(q: string) {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

export async function getClients(q?: string): Promise<(Client & { documents: number })[]> {
  const supabase = await createClient();
  let query = supabase.from("clients").select("*").order("name");
  if (q) {
    const p = likePattern(q);
    query = query.or(`name.ilike.${p},contact_name.ilike.${p},email.ilike.${p},nif.ilike.${p},cin.ilike.${p}`);
  }
  const [{ data }, { data: docs }] = await Promise.all([query, supabase.from("invoices").select("client_id")]);
  const counts = new Map<string, number>();
  for (const d of docs ?? []) counts.set(d.client_id, (counts.get(d.client_id) ?? 0) + 1);
  return (data ?? []).map((c) => ({ ...c, documents: counts.get(c.id) ?? 0 }));
}

export async function getClient(id: string): Promise<Client | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("clients").select("*").eq("id", id).maybeSingle();
  return data;
}

export async function getInvoices(filters: {
  type?: InvoiceType;
  status?: InvoiceStatus;
  clientId?: string;
  q?: string;
} = {}): Promise<InvoiceListItem[]> {
  const supabase = await createClient();
  let query = supabase
    .from("invoices")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(300);
  if (filters.type) query = query.eq("type", filters.type);
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.clientId) query = query.eq("client_id", filters.clientId);

  const [{ data }, { data: clients }] = await Promise.all([query, supabase.from("clients").select("id, name")]);
  const names = new Map((clients ?? []).map((c) => [c.id, c]));
  let rows = (data ?? []).map((r) => ({ ...r, client: names.get(r.client_id) ?? null }));
  if (filters.q) {
    const q = filters.q.toLocaleLowerCase("fr");
    rows = rows.filter(
      (r) => r.invoice_number?.toLocaleLowerCase("fr").includes(q) || r.client?.name.toLocaleLowerCase("fr").includes(q),
    );
  }
  return rows;
}

export async function getInvoice(id: string): Promise<InvoiceDetail | null> {
  const supabase = await createClient();
  const { data: doc } = await supabase.from("invoices").select("*").eq("id", id).maybeSingle();
  if (!doc) return null;

  const [{ data: client }, { data: items }, { data: quote }, { data: converted }, payment] = await Promise.all([
    supabase.from("clients").select("*").eq("id", doc.client_id).single(),
    supabase.from("invoice_items").select("*").eq("invoice_id", id).order("position"),
    doc.quote_id
      ? supabase.from("invoices").select("id, invoice_number").eq("id", doc.quote_id).maybeSingle()
      : Promise.resolve({ data: null }),
    doc.type === "quote"
      ? supabase.from("invoices").select("id, invoice_number, status").eq("quote_id", id).neq("status", "cancelled").maybeSingle()
      : Promise.resolve({ data: null }),
    doc.transaction_id ? getPayment(doc.transaction_id) : Promise.resolve(null),
  ]);
  if (!client) return null;
  return { ...doc, client, items: items ?? [], quote: quote ?? null, converted: converted ?? null, payment };
}

async function getPayment(transactionId: string) {
  const supabase = await createClient();
  const { data: tx } = await supabase
    .from("transactions")
    .select("id, transaction_date, account_id")
    .eq("id", transactionId)
    .maybeSingle();
  if (!tx) return null;
  const { data: account } = await supabase.from("account_labels").select("name").eq("id", tx.account_id).maybeSingle();
  return { id: tx.id, transaction_date: tx.transaction_date, account_name: account?.name ?? "—" };
}

export async function getCompanySettings(): Promise<CompanySettings | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("company_settings").select("*").limit(1).maybeSingle();
  return data;
}
