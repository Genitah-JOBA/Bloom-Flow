import type { ReactNode } from "react";
import { cn } from "@/shared/utils";

/**
 * Carte KPI (charte, « Exemple d'interface ») : fond crème, bord sable,
 * sur-titre Inter en capitales, montant Inter gras, indicateurs de variation, action.
 * `inverse` (fond Espresso, accent Caramel) est réservé au Solde total consolidé.
 */
export function KpiCard({
  label,
  value,
  unit = "Ar",
  meta,
  action,
  inverse = false,
  className,
}: {
  label: string;
  value: string;
  unit?: string;
  meta?: ReactNode;
  action?: ReactNode;
  inverse?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid gap-3 rounded-xl border bg-card p-6 text-card-foreground",
        inverse && "dark border-espresso bg-espresso text-creme",
        className,
      )}
    >
      <span className="type-eyebrow text-muted-foreground">{label}</span>
      <span className="type-amount-xl text-heading">
        {value}
        {unit && <small className="ml-1.5 text-[18px] font-semibold text-muted-foreground">{unit}</small>}
      </span>
      {meta && <div className="flex flex-wrap items-center gap-2">{meta}</div>}
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}
