import { Ban, Check, Clock, Pencil, Send, ThumbsDown, ThumbsUp, TriangleAlert, type LucideIcon } from "lucide-react";
import { Badge } from "@/views/ui/badge";
import { statusLabel, type DisplayStatus } from "@/shared/invoicing/labels";
import type { InvoiceType } from "@/shared/types/database.types";

const STYLE: Record<DisplayStatus, { variant: "draft" | "pending" | "approved" | "rejected" | "overdue" | "transfer"; icon: LucideIcon }> =
  {
    draft: { variant: "draft", icon: Pencil },
    sent: { variant: "pending", icon: Send },
    accepted: { variant: "approved", icon: ThumbsUp },
    declined: { variant: "rejected", icon: ThumbsDown },
    paid: { variant: "approved", icon: Check },
    overdue: { variant: "overdue", icon: TriangleAlert },
    cancelled: { variant: "draft", icon: Ban },
  };

/** Statut d'un devis ou d'une facture : icône + libellé accordé. */
export function DocStatusBadge({ type, status }: { type: InvoiceType; status: DisplayStatus }) {
  const { variant, icon: Icon } = STYLE[status] ?? { variant: "draft", icon: Clock };
  return (
    <Badge variant={variant}>
      <Icon aria-hidden data-icon="inline-start" />
      {statusLabel(type, status)}
    </Badge>
  );
}
