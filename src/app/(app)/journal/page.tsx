import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { loadAuditLog } from "@/server/controllers/audit.loaders";
import { formatDateTime } from "@/shared/format";
import { AUDITED_TABLES, type AuditFiltersInput } from "@/shared/validation/admin";
import { AuditChanges } from "@/views/admin/audit-changes";
import { ACTION_LABEL, TABLE_LABEL, recordHref } from "@/views/admin/audit-labels";
import { Field, SelectField } from "@/views/forms/fields";
import { EmptyState, PageHeader, TableSkeleton } from "@/views/layout/page-header";
import { Button } from "@/views/ui/button";

export const metadata: Metadata = { title: "Journal d'audit" };

type SP = Record<string, string | string[] | undefined>;

export default function AuditPage({ searchParams }: PageProps<"/journal">) {
  return (
    <div className="mx-auto grid max-w-6xl gap-8">
      <PageHeader
        overline="Administration"
        title="Journal d'audit"
        description="Chaque création, modification ou suppression, enregistrée par la base avec son auteur et les valeurs avant et après. Le journal ne peut être ni modifié ni effacé."
      />
      <Suspense fallback={<TableSkeleton rows={10} />}>
        <Audit searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function pageHref(filters: AuditFiltersInput, page: number) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...filters, page: page > 1 ? String(page) : undefined })) if (v) p.set(k, String(v));
  const s = p.toString();
  return s ? `/journal?${s}` : "/journal";
}

async function Audit({ searchParams }: { searchParams: Promise<SP> }) {
  const { filters, rows, total, page, pageCount, profiles } = await loadAuditLog(await searchParams);
  const hasFilters = Object.entries(filters).some(([k, v]) => k !== "page" && v);

  return (
    <div className="grid gap-6">
      <form method="get" className="grid gap-4 rounded-lg border bg-card p-5" role="search" aria-label="Filtrer le journal d'audit">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <SelectField
            name="table"
            label="Élément"
            placeholder="Tous"
            defaultValue={filters.table ?? ""}
            options={AUDITED_TABLES.map((t) => ({ value: t, label: TABLE_LABEL[t] ?? t }))}
          />
          <SelectField
            name="action"
            label="Action"
            placeholder="Toutes"
            defaultValue={filters.action ?? ""}
            options={(["INSERT", "UPDATE", "DELETE"] as const).map((a) => ({ value: a, label: ACTION_LABEL[a] }))}
          />
          <SelectField
            name="par"
            label="Auteur"
            placeholder="Tous"
            defaultValue={filters.par ?? ""}
            options={profiles.map((p) => ({ value: p.id, label: p.name }))}
          />
          <Field name="du" label="Du" type="date" defaultValue={filters.du} />
          <Field name="au" label="Au" type="date" defaultValue={filters.au} />
        </div>
        {filters.record && <input type="hidden" name="record" value={filters.record} />}
        <div className="flex flex-wrap gap-3">
          <Button type="submit">
            <Search aria-hidden data-icon="inline-start" />
            Filtrer
          </Button>
          {hasFilters && (
            <Button asChild variant="outline">
              <Link href="/journal">Effacer les filtres</Link>
            </Button>
          )}
        </div>
      </form>

      <p className="type-body text-muted-foreground" aria-live="polite">
        {total === 0 ? "Aucune entrée" : total === 1 ? "1 entrée" : `${total.toLocaleString("fr-FR")} entrées`}
        {filters.record && " pour cet élément"}
      </p>

      {rows.length ? (
        <ol className="grid gap-3">
          {rows.map((e) => {
            const href = recordHref(e.table_name, e.record_id);
            const name = (e.new_data?.name ?? e.new_data?.full_name ?? e.new_data?.invoice_number ?? e.old_data?.name ?? e.old_data?.invoice_number) as
              | string
              | undefined;
            return (
              <li key={e.id} className="rounded-lg border bg-background">
                <details className="group">
                  <summary className="flex min-h-14 cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 [&::-webkit-details-marker]:hidden">
                    <span className="type-small w-36 shrink-0 text-muted-foreground">{formatDateTime(e.created_at)}</span>
                    <span className="inline-flex rounded-full border px-2 py-0.5 text-xs font-medium">{ACTION_LABEL[e.action]}</span>
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="font-medium text-foreground">{TABLE_LABEL[e.table_name] ?? e.table_name}</span>
                      {name && <span className="text-muted-foreground"> · {String(name)}</span>}
                    </span>
                    <span className="type-small text-muted-foreground">{e.performed_by?.name ?? "Système"}</span>
                    <ChevronRight aria-hidden className="size-4 text-muted-foreground transition-transform group-open:rotate-90" />
                  </summary>
                  <div className="grid gap-3 border-t px-4 py-4">
                    <AuditChanges entry={e} />
                    <div className="flex flex-wrap gap-4 text-sm">
                      {href && (
                        <Link href={href} className="font-medium text-brand hover:underline">
                          Ouvrir l&apos;élément
                        </Link>
                      )}
                      {e.record_id && !filters.record && (
                        <Link href={pageHref({ record: e.record_id }, 1)} className="font-medium text-brand hover:underline">
                          Tout l&apos;historique de cet élément
                        </Link>
                      )}
                    </div>
                  </div>
                </details>
              </li>
            );
          })}
        </ol>
      ) : (
        <EmptyState title="Aucune entrée">{hasFilters ? "Aucune entrée ne correspond à ces filtres." : "Le journal est vide."}</EmptyState>
      )}

      {pageCount > 1 && (
        <nav aria-label="Pagination" className="flex items-center justify-between gap-4">
          <Button asChild variant="outline" disabled={page <= 1}>
            {page > 1 ? (
              <Link href={pageHref(filters, page - 1)}>
                <ChevronLeft aria-hidden data-icon="inline-start" />
                Plus récentes
              </Link>
            ) : (
              <span aria-disabled>
                <ChevronLeft aria-hidden data-icon="inline-start" />
                Plus récentes
              </span>
            )}
          </Button>
          <span className="type-small text-muted-foreground">
            Page {page} sur {pageCount}
          </span>
          <Button asChild variant="outline">
            {page < pageCount ? (
              <Link href={pageHref(filters, page + 1)}>
                Plus anciennes
                <ChevronRight aria-hidden data-icon="inline-end" />
              </Link>
            ) : (
              <span aria-disabled className="pointer-events-none opacity-50">
                Plus anciennes
                <ChevronRight aria-hidden data-icon="inline-end" />
              </span>
            )}
          </Button>
        </nav>
      )}
    </div>
  );
}
