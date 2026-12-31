import type { InvoiceStatus, InvoiceType } from "@/shared/types/database.types";

/**
 * Libellés des devis et factures. « Devis » est masculin, « facture » féminin :
 * les statuts s'accordent (émis / émise, annulé / annulée).
 */
export const DOC_LABEL: Record<InvoiceType, { one: string; many: string; a: string; the: string }> = {
  quote: { one: "Devis", many: "Devis", a: "un devis", the: "le devis" },
  invoice: { one: "Facture", many: "Factures", a: "une facture", the: "la facture" },
};

/** Statut affiché : « Échue » est calculé (facture émise dont l'échéance est passée). */
export type DisplayStatus = InvoiceStatus;

export function displayStatus(
  doc: { type: InvoiceType; status: InvoiceStatus; due_date: string | null },
  today: string,
): DisplayStatus {
  if (doc.type === "invoice" && (doc.status === "sent" || doc.status === "overdue")) {
    return doc.due_date && doc.due_date < today ? "overdue" : "sent";
  }
  return doc.status;
}

export function statusLabel(type: InvoiceType, status: DisplayStatus): string {
  const f = type === "invoice";
  switch (status) {
    case "draft":
      return "Brouillon";
    case "sent":
      return f ? "Émise" : "Émis";
    case "accepted":
      return "Accepté";
    case "declined":
      return "Refusé";
    case "paid":
      return "Payée";
    case "overdue":
      return "Échue";
    case "cancelled":
      return f ? "Annulée" : "Annulé";
  }
}

export const QUOTE_STATUSES: InvoiceStatus[] = ["draft", "sent", "accepted", "declined", "cancelled"];
export const INVOICE_STATUSES: DisplayStatus[] = ["draft", "sent", "overdue", "paid", "cancelled"];

/** Ligne d'identifiants : « NIF 123 · STAT 456 · RCS 789 » (entreprise) ou « CIN … · NIF … » (particulier). */
export function fiscalLine(x: { nif: string | null; stat: string | null; rcs: string | null; cin?: string | null }) {
  return [x.cin && `CIN ${x.cin}`, x.nif && `NIF ${x.nif}`, x.stat && `STAT ${x.stat}`, x.rcs && `RCS ${x.rcs}`]
    .filter(Boolean)
    .join(" · ");
}

export const CLIENT_KIND_LABEL = { company: "Entreprise", individual: "Particulier" } as const;
