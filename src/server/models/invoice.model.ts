import "server-only";
import { createClient } from "@/server/db/supabase";
import type { InvoiceStatus, InvoiceType, Json } from "@/shared/types/database.types";
import type { InvoiceDetail, InvoiceListItem } from "@/shared/types/domain";
import { findAccountLabel } from "./account.model";
import { failure, success, type Result } from "./result";

/**
 * Model « devis et factures ». La base applique la numérotation à l'émission, les totaux,
 * la machine à états et l'encaissement atomique (RPC save_invoice_draft,
 * convert_quote_to_invoice, record_invoice_payment).
 */

// --- Lectures -----------------------------------------------------------------------

export async function listInvoices(
  filters: { type?: InvoiceType; status?: InvoiceStatus; clientId?: string; q?: string } = {},
): Promise<InvoiceListItem[]> {
  const supabase = await createClient();
  let query = supabase.from("invoices").select("*").order("created_at", { ascending: false }).limit(300);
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

export async function findInvoice(id: string): Promise<InvoiceDetail | null> {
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
    doc.transaction_id ? findPayment(doc.transaction_id) : Promise.resolve(null),
  ]);
  if (!client) return null;
  return { ...doc, client, items: items ?? [], quote: quote ?? null, converted: converted ?? null, payment };
}

async function findPayment(transactionId: string) {
  const supabase = await createClient();
  const { data: tx } = await supabase.from("transactions").select("id, transaction_date, account_id").eq("id", transactionId).maybeSingle();
  if (!tx) return null;
  const account = await findAccountLabel(tx.account_id);
  return { id: tx.id, transaction_date: tx.transaction_date, account_name: account?.name ?? "—" };
}

// --- Écritures ----------------------------------------------------------------------

export type DraftInput = {
  id?: string;
  doc: { type: InvoiceType; client_id: string; currency: string; issue_date: string; due_date: string | null; notes: string | null };
  items: Json;
};

/** Enregistre en-tête et lignes d'un brouillon en une seule transaction ; renvoie son id. */
export async function saveDraft({ id, doc, items }: DraftInput): Promise<Result<string>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_invoice_draft", { p_id: id ?? null, p_doc: doc, p_items: items });
  return error || !data ? failure(error) : success(data);
}

/** Change le statut ; la base vérifie que la transition est permise. */
export async function setInvoiceStatus(id: string, status: "sent" | "accepted" | "declined" | "cancelled"): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.from("invoices").update({ status }).eq("id", id);
  return error ? failure(error) : success(null);
}

/** Supprime un brouillon ; renvoie son type (pour revenir au bon onglet). */
export async function deleteDraft(id: string): Promise<Result<InvoiceType>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("invoices").delete().eq("id", id).eq("status", "draft").select("type");
  if (error) return failure(error);
  if (!data?.length) return failure("Seul un brouillon peut être supprimé.");
  return success(data[0]!.type);
}

/** Devis accepté → facture brouillon ; renvoie l'id de la facture. */
export async function convertQuote(quoteId: string): Promise<Result<string>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("convert_quote_to_invoice", { p_quote_id: quoteId });
  return error || !data ? failure(error) : success(data);
}

/** Entrée validée du montant TTC + facture payée, en une seule transaction. */
export type PayerDetails = { name: string | null; phone: string | null; bank: string | null; account: string | null; sentOn: string | null };

export async function recordPayment(p: {
  invoiceId: string;
  accountId: string;
  paymentDate: string;
  categoryId: string;
  payer: PayerDetails;
}): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_invoice_payment", {
    p_invoice_id: p.invoiceId,
    p_account_id: p.accountId,
    p_payment_date: p.paymentDate,
    p_category_id: p.categoryId,
    p_payer_name: p.payer.name,
    p_payer_phone: p.payer.phone,
    p_payer_bank: p.payer.bank,
    p_payer_account: p.payer.account,
    p_sent_on: p.payer.sentOn,
  });
  return error ? failure(error) : success(null);
}
