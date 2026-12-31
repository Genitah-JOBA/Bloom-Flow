import { formatAmount, type Currency } from "@/shared/format";
import type { CategoryShare } from "@/shared/types/domain";

/**
 * Répartition des dépenses par poste : barres horizontales classées, une seule teinte.
 * Les couleurs des catégories (toutes dans les bruns de la charte) seraient trop proches
 * pour un diagramme circulaire ; des barres sur une même ligne de base se comparent
 * exactement. La pastille de la catégorie sert de repère, le nom et le montant sont écrits.
 */

const MAX_ROWS = 7;

export function CategoryBars({ data, currency = "MGA" }: { data: CategoryShare[]; currency?: Currency }) {
  if (!data.length) {
    return <p className="type-body text-muted-foreground">Aucune dépense validée sur la période.</p>;
  }

  // Au-delà de 7 postes, le reste est regroupé dans « Autres postes ».
  const head = data.slice(0, MAX_ROWS);
  const tail = data.slice(MAX_ROWS);
  const rows = tail.length
    ? [...head, { category_id: "autres", name: `Autres postes (${tail.length})`, color_hex: "", total: tail.reduce((n, c) => n + c.total, 0) }]
    : head;
  const total = data.reduce((n, c) => n + c.total, 0);
  const max = Math.max(...rows.map((r) => r.total));

  return (
    <ol className="grid gap-3.5" aria-label="Dépenses par poste, du plus important au plus faible">
      {rows.map((r) => {
        const share = total ? r.total / total : 0;
        return (
          <li key={r.category_id} className="grid gap-1.5" title={`${r.name} : ${formatAmount(r.total, { currency, decimals: 0 })} (${Math.round(share * 100)} %)`}>
            <div className="flex items-baseline justify-between gap-4 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <span
                  aria-hidden
                  className="size-2.5 shrink-0 rounded-full border border-border"
                  style={{ backgroundColor: r.color_hex || "transparent" }}
                />
                <span className="truncate text-foreground">{r.name}</span>
              </span>
              <span className="shrink-0 whitespace-nowrap">
                <span className="type-amount text-foreground">{formatAmount(r.total, { currency, decimals: 0 })}</span>
                <span className="ml-2 text-muted-foreground">{Math.round(share * 100)} %</span>
              </span>
            </div>
            <div aria-hidden className="h-2 rounded-full bg-muted">
              <div className="h-2 rounded-full bg-brand" style={{ width: `${Math.max(2, (r.total / max) * 100)}%` }} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}
