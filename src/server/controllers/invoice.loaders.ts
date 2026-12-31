import "server-only";
import { listAccounts } from "@/server/models/account.model";
import { listCategories } from "@/server/models/category.model";
import { listClients } from "@/server/models/client.model";
import { findCompany } from "@/server/models/company.model";
import { findInvoice, listInvoices } from "@/server/models/invoice.model";
import { requirePermission } from "@/server/services/session.service";
import { todayIso } from "@/shared/format";
import { displayStatus } from "@/shared/invoicing/labels";
import type { InvoiceType } from "@/shared/types/database.types";
import type { CompanySettings } from "@/shared/types/domain";
import { isUuid } from "./form";

/** Loaders des devis et factures (Directeur financier). */

/** Valeurs par défaut de l'éditeur, tirées des paramètres de l'entreprise. */
function editorDefaults(type: InvoiceType, company: CompanySettings | null) {
  return {
    defaultTaxRate: Number(company?.default_tax_rate ?? 20),
    defaultDelay: type === "quote" ? (company?.quote_validity_days ?? 30) : (company?.payment_terms_days ?? 30),
  };
}

export async function loadInvoices(type: InvoiceType, q?: string) {
  await requirePermission("invoices.manage");
  return listInvoices({ type, q });
}

/** Nouveau document : clients et valeurs par défaut. */
export async function loadNewInvoice(type: InvoiceType) {
  await requirePermission("invoices.manage");
  const [clients, company] = await Promise.all([listClients(), findCompany()]);
  return { clients, ...editorDefaults(type, company) };
}

/** Document, mentions de l'entreprise et, s'il peut être encaissé, comptes et catégories d'entrée. */
export async function loadInvoice(id: string) {
  await requirePermission("invoices.manage");
  if (!isUuid(id)) return null;
  const doc = await findInvoice(id);
  if (!doc) return null;

  const today = todayIso();
  const status = displayStatus(doc, today);
  const payable = doc.type === "invoice" && (status === "sent" || status === "overdue");
  const [company, accounts, categories] = await Promise.all([
    findCompany(),
    payable ? listAccounts() : Promise.resolve([]),
    payable ? listCategories({ type: "income" }) : Promise.resolve([]),
  ]);
  return {
    doc,
    company,
    today,
    status,
    payable,
    // Seuls les comptes de la devise de la facture peuvent recevoir l'encaissement.
    accounts: accounts.filter((a) => a.currency === doc.currency),
    categories,
  };
}

/** Brouillon à modifier ; « issued » si le document n'est plus un brouillon, null si introuvable. */
export async function loadInvoiceDraft(id: string) {
  await requirePermission("invoices.manage");
  if (!isUuid(id)) return null;
  const [doc, clients, company] = await Promise.all([findInvoice(id), listClients(), findCompany()]);
  if (!doc) return null;
  if (doc.status !== "draft") return "issued" as const;
  return { doc, clients, ...editorDefaults(doc.type, company) };
}

/** Données du PDF ; null si introuvable. */
export async function loadInvoicePdf(id: string) {
  await requirePermission("invoices.manage");
  if (!isUuid(id)) return null;
  const [doc, company] = await Promise.all([findInvoice(id), findCompany()]);
  return doc ? { doc, company } : null;
}
