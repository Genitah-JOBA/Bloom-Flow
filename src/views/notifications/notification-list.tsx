import Link from "next/link";
import { Bell, Check, CheckCheck, CircleCheck, CircleX, UserX, type LucideIcon } from "lucide-react";
import { markNotificationReadAction } from "@/server/controllers/notification.actions";
import { formatAmount, formatDateTime } from "@/shared/format";
import type { AppNotification } from "@/shared/types/domain";
import { cn } from "@/shared/utils";
import { SubmitButton } from "@/views/forms/fields";
import { Button } from "@/views/ui/button";

type Kind = AppNotification["kind"];

const ICON: Record<Kind, LucideIcon> = {
  expense_submitted: Bell,
  expense_approved: CircleCheck,
  expense_rejected: CircleX,
  account_deactivated: UserX,
};

function headline(n: AppNotification) {
  const who = n.actor_name || (n.kind === "expense_submitted" ? "Un collaborateur" : "Le Directeur financier");
  if (n.kind === "account_deactivated") return `Le compte de ${n.actor_name || "un collaborateur"} a été désactivé automatiquement`;
  if (n.kind === "expense_approved") return `Votre demande de dépense a été validée par ${who}`;
  if (n.kind === "expense_rejected") return `Votre demande de dépense a été rejetée par ${who}`;
  return `${who} a soumis une demande de dépense`;
}

/** Bouton « Tout marquer comme lu » (en-tête de page). */
export function MarkAllReadButton() {
  return (
    <form action={markNotificationReadAction}>
      <SubmitButton variant="outline" pendingLabel="Enregistrement…">
        <CheckCheck aria-hidden />
        Tout marquer comme lu
      </SubmitButton>
    </form>
  );
}

/** Liste des notifications, les plus récentes d'abord. Non lue : filet Caramel et mention « Nouveau ». */
export function NotificationList({ notifications, canApprove }: { notifications: AppNotification[]; canApprove: boolean }) {
  return (
    <ul className="grid gap-3" aria-label="Notifications">
      {notifications.map((n) => {
        const unread = !n.read_at;
        const Icon = ICON[n.kind] ?? Bell;
        return (
          <li
            key={n.id}
            className={cn(
              "relative flex flex-wrap items-start gap-4 rounded-lg border bg-card p-4 sm:flex-nowrap sm:p-5",
              unread && "border-l-4 border-l-caramel",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "grid size-10 shrink-0 place-items-center rounded-full",
                unread ? "bg-espresso text-caramel" : "bg-sable text-chocolat",
              )}
            >
              <Icon className="size-[18px]" />
            </span>

            <div className="grid min-w-0 flex-1 gap-1">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {unread && (
                  <span className="rounded-full bg-espresso px-2 py-0.5 text-[11px] font-semibold tracking-wide text-caramel uppercase">
                    Nouveau
                  </span>
                )}
                <span className={cn("text-heading", unread ? "font-semibold" : "font-medium")}>
                  {headline(n)}
                </span>
              </p>
              <p className="type-body">
                {n.amount != null && (
                  <span className="font-semibold tabular-nums">{formatAmount(n.amount, { currency: n.currency ?? "MGA" })}</span>
                )}
                {n.category_name && <span className="text-muted-foreground"> · {n.category_name}</span>}
              </p>
              {n.kind === "expense_rejected" && n.reason && (
                <p className="type-small rounded-md bg-negative-bg px-3 py-2 text-negative">
                  <span className="font-semibold">Motif du rejet :</span> {n.reason}
                </p>
              )}
              {n.kind === "account_deactivated" && (
                <p className="type-small text-muted-foreground">
                  Sa fiche personnelle n’était pas complète 15 jours après la création du compte. Vous pouvez le réactiver dans Utilisateurs : un
                  nouveau délai de 15 jours commencera.
                </p>
              )}
              {n.kind === "expense_approved" && (
                <p className="type-small text-positive">Le compte est débité. Pensez à joindre le reçu après l’achat.</p>
              )}
              {n.notes && <p className="type-small line-clamp-2 text-muted-foreground">« {n.notes} »</p>}
              <p className="type-small text-muted-foreground">
                <time dateTime={n.created_at}>{formatDateTime(n.created_at)}</time>
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col sm:items-end">
              {n.kind === "expense_submitted" && canApprove && (
                <Button asChild size="sm">
                  <Link href="/validation">Examiner</Link>
                </Button>
              )}
              {n.kind === "account_deactivated" && canApprove && (
                <Button asChild size="sm" variant="outline">
                  <Link href="/utilisateurs">Gérer les utilisateurs</Link>
                </Button>
              )}
              {(n.kind === "expense_approved" || n.kind === "expense_rejected") && n.transaction_id && (
                <Button asChild size="sm" variant="outline">
                  <Link href={`/depenses/${n.transaction_id}`}>Voir la demande</Link>
                </Button>
              )}
              {unread && (
                <form action={markNotificationReadAction}>
                  <input type="hidden" name="id" value={n.id} />
                  <SubmitButton size="sm" variant="ghost" pendingLabel="…" aria-label="Marquer comme lue">
                    <Check aria-hidden />
                    Marquer comme lue
                  </SubmitButton>
                </form>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
