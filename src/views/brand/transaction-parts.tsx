import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Paperclip, Undo2 } from "lucide-react";
import { Badge } from "@/views/ui/badge";
import { formatAmount, formatDate } from "@/shared/format";
import type { TransactionView } from "@/shared/types/domain";
import type { TransactionType } from "@/shared/types/database.types";
import { cn } from "@/shared/utils";

export const TYPE_LABELS: Record<TransactionType, string> = {
  income: "Entrée",
  expense: "Sortie",
  transfer: "Virement interne",
};

/** Type de mouvement : icône + mot (jamais la couleur seule). */
export function TransactionTypeLabel({ type, reversal = false }: { type: TransactionType; reversal?: boolean }) {
  const Icon = reversal ? Undo2 : type === "income" ? ArrowDownLeft : type === "expense" ? ArrowUpRight : ArrowLeftRight;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <Icon aria-hidden className="size-4 shrink-0 text-brand" />
      {reversal ? `Contre-passation (${TYPE_LABELS[type].toLowerCase()})` : TYPE_LABELS[type]}
    </span>
  );
}

/** Sens de l'opération pour le compte principal : + entrée, − sortie, rien pour un virement. */
export function transactionSign(t: Pick<TransactionView, "type" | "reverses_id">): "in" | "out" | "none" {
  if (t.type === "transfer") return "none";
  const base = t.type === "income" ? "in" : "out";
  return t.reverses_id ? (base === "in" ? "out" : "in") : base;
}

/** Montant signé, Inter tabulaire. Le signe porte le sens ; pas de vert/rouge dans les tableaux. */
export function TransactionAmount({ transaction, className }: { transaction: TransactionView; className?: string }) {
  return (
    <span className={cn("type-amount whitespace-nowrap", className)}>
      {formatAmount(transaction.amount, { currency: transaction.currency, sign: transactionSign(transaction) })}
    </span>
  );
}

export function CategoryChip({ category }: { category: TransactionView["category"] }) {
  if (!category) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: category.color_hex }} />
      {category.name}
    </span>
  );
}

/** Compte, ou « source → cible » pour un virement. */
export function AccountFlow({ transaction }: { transaction: TransactionView }) {
  const source = transaction.account?.name ?? "Compte inconnu";
  if (transaction.type !== "transfer") return <span className="whitespace-nowrap">{source}</span>;
  return (
    <span className="whitespace-nowrap">
      {source} <span aria-label="vers">→</span> {transaction.target_account?.name ?? "Compte inconnu"}
    </span>
  );
}

export function TransactionDate({ value }: { value: string }) {
  return <time dateTime={value} className="whitespace-nowrap tabular-nums">{formatDate(value)}</time>;
}

/** Dépense validée (non contre-passée) dont le reçu reste à joindre après l'achat. */
export function isMissingReceipt(
  t: Pick<TransactionView, "type" | "status" | "receipt_path" | "reverses_id" | "reversed_by_id">,
): boolean {
  return t.type === "expense" && t.status === "approved" && !t.receipt_path && !t.reverses_id && !t.reversed_by_id;
}

export function MissingReceiptBadge() {
  return (
    <Badge variant="pending">
      <Paperclip aria-hidden data-icon="inline-start" />
      Justificatif manquant
    </Badge>
  );
}
