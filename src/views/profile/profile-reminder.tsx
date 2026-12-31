import Link from "next/link";
import { CircleAlert } from "lucide-react";
import { formatDate } from "@/shared/format";
import { Button } from "@/views/ui/button";

/**
 * Bandeau « fiche personnelle à compléter », en tête de chaque page.
 * enforced : le compte sera désactivé à l'échéance (tous sauf le Directeur financier).
 */
export function ProfileReminder({ dueAt, daysLeft, enforced }: { dueAt: string; daysLeft: number; enforced: boolean }) {
  const when = daysLeft <= 0 ? "aujourd'hui" : daysLeft === 1 ? "demain" : `dans ${daysLeft} jours`;
  const urgent = enforced && daysLeft <= 3;
  return (
    <div
      role="status"
      className={
        urgent
          ? "mb-6 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg border border-negative/40 bg-negative-bg p-4 text-negative"
          : "mb-6 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg border bg-card p-4"
      }
    >
      <CircleAlert aria-hidden className="size-5 shrink-0 text-current" />
      <p className="type-body min-w-0 flex-1">
        <span className="font-semibold">Complétez votre fiche personnelle</span> (nom, CIN ou passeport, téléphone, adresse).{" "}
        {enforced ? (
          <>
            Sans cela, votre compte sera désactivé automatiquement le <strong>{formatDate(dueAt)}</strong> ({when}).
          </>
        ) : (
          "Elle est demandée à chaque collaborateur."
        )}
      </p>
      <Button asChild size="sm" variant={urgent ? "destructive" : "default"} className="w-full sm:w-auto">
        <Link href="/profil">Compléter mon profil</Link>
      </Button>
    </div>
  );
}
