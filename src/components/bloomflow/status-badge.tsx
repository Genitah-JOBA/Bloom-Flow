import { ArrowLeftRight, Check, Clock, Pencil, TriangleAlert, X, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";

/**
 * Badge de statut BloomFlow : toujours une icône + un libellé français.
 * Ne jamais afficher la valeur technique (ex. pending_approval) à l'utilisateur.
 */
export type Status =
  | "draft"
  | "pending_approval"
  | "approved"
  | "rejected"
  | "overdue"
  | "paid"
  | "transfer";

const STATUS: Record<
  Status,
  { label: string; variant: "draft" | "pending" | "approved" | "rejected" | "overdue" | "transfer"; icon: LucideIcon }
> = {
  draft: { label: "Brouillon", variant: "draft", icon: Pencil },
  pending_approval: { label: "En attente", variant: "pending", icon: Clock },
  approved: { label: "Validée", variant: "approved", icon: Check },
  rejected: { label: "Rejetée", variant: "rejected", icon: X },
  overdue: { label: "Échue", variant: "overdue", icon: TriangleAlert },
  paid: { label: "Payée", variant: "approved", icon: Check },
  transfer: { label: "Virement", variant: "transfer", icon: ArrowLeftRight },
};

export function StatusBadge({ status, label }: { status: Status; label?: string }) {
  const { label: defaultLabel, variant, icon: Icon } = STATUS[status];
  return (
    <Badge variant={variant}>
      <Icon aria-hidden data-icon="inline-start" />
      {label ?? defaultLabel}
    </Badge>
  );
}
