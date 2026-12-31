import type { TransactionView } from "@/shared/types/domain";

/**
 * Lignes d'export comptable, communes au CSV, à l'Excel et au PDF.
 * Les montants sont répartis en colonnes Entrée / Sortie / Virement (une contre-passation
 * y figure en négatif), ce que les cabinets comptables reprennent sans retraitement.
 */

export const EXPORT_TYPE: Record<TransactionView["type"], string> = { income: "Entrée", expense: "Sortie", transfer: "Virement interne" };
export const EXPORT_STATUS: Record<TransactionView["status"], string> = {
  draft: "Brouillon",
  pending_approval: "En attente",
  approved: "Validée",
  rejected: "Rejetée",
};

export type ExportRow = {
  date: string;
  type: string;
  flow: string;
  status: string;
  label: string;
  category: string;
  account: string;
  target: string;
  income: number | null;
  expense: number | null;
  transfer: number | null;
  currency: string;
  author: string;
  approvedBy: string;
  approvedAt: string;
  receipt: string;
  payerBank: string;
  payerName: string;
  payerContact: string;
  sentOn: string;
  reference: string;
};

export function toExportRow(t: TransactionView): ExportRow {
  const signed = t.reverses_id ? -t.amount : t.amount;
  return {
    date: t.transaction_date,
    type: t.reverses_id ? `Contre-passation (${EXPORT_TYPE[t.type].toLowerCase()})` : EXPORT_TYPE[t.type],
    flow: t.flow === "external" ? "Externe" : "Interne",
    status: EXPORT_STATUS[t.status],
    label: (t.notes ?? "").replace(/\s+/g, " ").trim(),
    category: t.category?.name ?? "",
    account: t.account?.name ?? "",
    target: t.target_account?.name ?? "",
    income: t.type === "income" ? signed : null,
    expense: t.type === "expense" ? signed : null,
    transfer: t.type === "transfer" ? signed : null,
    currency: t.currency,
    author: t.created_by.name,
    approvedBy: t.approved_by?.name ?? "",
    approvedAt: t.approved_at ? t.approved_at.slice(0, 10) : "",
    receipt: t.type === "expense" ? (t.receipt_path ? "Oui" : "Non") : "",
    payerBank: t.payment.bank ?? "",
    payerName: t.payment.name ?? "",
    payerContact: t.payment.phone ?? t.payment.account ?? "",
    sentOn: t.payment.sentOn ?? "",
    reference: t.id,
  };
}

export const EXPORT_COLUMNS: { key: keyof ExportRow; label: string; width: number; money?: boolean }[] = [
  { key: "date", label: "Date", width: 12 },
  { key: "type", label: "Type", width: 18 },
  { key: "flow", label: "Flux", width: 10 },
  { key: "status", label: "Statut", width: 12 },
  { key: "label", label: "Libellé", width: 40 },
  { key: "category", label: "Catégorie", width: 22 },
  { key: "account", label: "Compte", width: 18 },
  { key: "target", label: "Compte cible", width: 18 },
  { key: "income", label: "Entrée", width: 16, money: true },
  { key: "expense", label: "Sortie", width: 16, money: true },
  { key: "transfer", label: "Virement", width: 16, money: true },
  { key: "currency", label: "Devise", width: 8 },
  { key: "author", label: "Saisi par", width: 20 },
  { key: "approvedBy", label: "Validé par", width: 20 },
  { key: "approvedAt", label: "Date de validation", width: 14 },
  { key: "receipt", label: "Justificatif", width: 11 },
  { key: "payerBank", label: "Banque de l'émetteur", width: 20 },
  { key: "payerName", label: "Émetteur", width: 22 },
  { key: "payerContact", label: "N° de l'émetteur (tél. ou compte)", width: 22 },
  { key: "sentOn", label: "Date de l'envoi", width: 14 },
  { key: "reference", label: "Référence", width: 38 },
];

/** Nom de fichier : journal-bloomflow-AAAA-MM-JJ.ext */
export const exportFileName = (date: string, ext: string) => `journal-bloomflow-${date}.${ext}`;
