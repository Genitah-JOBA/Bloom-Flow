import type { ReactNode } from "react";

/** En-tête de page : sur-titre (serif, accent), titre Libre Baskerville, description, actions. */
export function PageHeader({
  overline,
  title,
  description,
  actions,
}: {
  overline?: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="min-w-0">
        {overline && <p className="type-overline">{overline}</p>}
        <h1 className="type-h1 mt-1">{title}</h1>
        {description && <div className="type-body mt-2 max-w-2xl text-muted-foreground">{description}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </header>
  );
}

/** Bloc vide (aucune donnée) avec une action éventuelle. */
export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="grid justify-items-center gap-3 rounded-lg border border-dashed bg-card px-6 py-12 text-center">
      <p className="type-h3">{title}</p>
      {children && <div className="type-body max-w-md text-muted-foreground">{children}</div>}
    </div>
  );
}

/** Squelette de chargement d'un tableau. */
export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div aria-hidden className="grid gap-2">
      <div className="h-11 animate-pulse rounded-md bg-secondary" />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-11 animate-pulse rounded-md bg-muted" />
      ))}
    </div>
  );
}
