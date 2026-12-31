import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileDown,
  FileSpreadsheet,
  FileText,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { EmptyState, PageHeader, TableSkeleton } from "@/views/layout/page-header";
import { Field, SelectField } from "@/views/forms/fields";
import { TransactionList } from "@/views/treasury/transaction-list";
import { Button } from "@/views/ui/button";
import { cn } from "@/shared/utils";
import { loadCurrentUser } from "@/server/controllers/session.loaders";
import { loadJournal } from "@/server/controllers/transaction.loaders";
import { can } from "@/shared/permissions";
import type { JournalFilters } from "@/shared/validation/treasury";

export const metadata: Metadata = { title: "Journal des opérations" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function JournalPage({ searchParams }: PageProps<"/transactions">) {
  return (
    <div className="mx-auto grid max-w-7xl gap-8">
      <Suspense fallback={<PageHeader overline="Trésorerie" title="Journal des opérations" />}>
        <Header />
      </Suspense>
      <Suspense fallback={<TableSkeleton rows={10} />}>
        <Journal searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Header() {
  const user = await loadCurrentUser();
  const canRecord = can(user.role, "treasury.record");
  return (
    <PageHeader
      overline="Trésorerie"
      title="Journal des opérations"
      description={
        can(user.role, "transactions.viewAll")
          ? user.role === "investor"
            ? "Toutes les opérations, en lecture seule."
            : "Toutes les opérations : entrées, sorties et virements internes."
          : "Vos demandes et leurs mouvements."
      }
      actions={
        canRecord && (
          <>
            <Button asChild size="lg" className="flex-1 sm:flex-none">
              <Link href="/transactions/entree">
                <ArrowDownLeft aria-hidden />
                Nouvelle entrée
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="flex-1 sm:flex-none">
              <Link href="/transactions/virement">
                <ArrowLeftRight aria-hidden />
                Nouveau virement
              </Link>
            </Button>
          </>
        )
      }
    />
  );
}

async function Journal({ searchParams }: { searchParams: SearchParams }) {
  const journal = await loadJournal(await searchParams);
  if (!journal) {
    return <EmptyState title="Accès refusé">Votre rôle ne donne pas accès au journal.</EmptyState>;
  }
  const { user, filters, seesAll, rows, total, page, pageCount, accounts, categories, profiles } = journal;
  // L'onglet (flux) n'est pas un filtre : « Effacer » le conserve.
  const hasFilters = Object.entries(filters).some(([k, v]) => k !== "page" && k !== "flux" && v);
  // Filtres repliés sous « Plus de filtres » : ouverts d'office s'ils sont utilisés.
  const advanced = Object.entries(filters).filter(([k, v]) => k !== "page" && k !== "q" && k !== "flux" && v).length;
  // Les exports portent sur toute la sélection filtrée (pas seulement la page affichée).
  const exportQuery = new URLSearchParams(
    Object.entries(filters).filter((e): e is [string, string] => e[0] !== "page" && typeof e[1] === "string" && e[1] !== ""),
  ).toString();
  const exportHref = (format: string) => `/transactions/export?format=${format}${exportQuery ? `&${exportQuery}` : ""}`;
  const canSheets = can(user.role, "transactions.exportSheets");
  const canPdf = can(user.role, "transactions.exportPdf");

  const tabHref = (flux?: "interne" | "externe") => {
    const p = new URLSearchParams();
    for (const [k, val] of Object.entries(filters)) if (val && k !== "page" && k !== "flux") p.set(k, String(val));
    if (flux) p.set("flux", flux);
    const qs = p.toString();
    return qs ? `/transactions?${qs}` : "/transactions";
  };
  const TABS = [
    { flux: undefined, label: "Tout", hint: "Toutes les opérations" },
    { flux: "interne" as const, label: "Interne", hint: "Au sein de l’entreprise : dépenses, virements, apports" },
    { flux: "externe" as const, label: "Externe", hint: "Avec les clients : encaissements et paiements de factures" },
  ];
  const currentTab = TABS.find((t) => t.flux === filters.flux) ?? TABS[0]!;

  return (
    <div className="grid gap-6">
      <nav aria-label="Flux" className="grid gap-2">
        <div className="grid w-full grid-cols-3 gap-1 rounded-lg border bg-card p-1 sm:flex sm:w-fit">
          {TABS.map((tab) => (
            <Link
              key={tab.label}
              href={tabHref(tab.flux)}
              aria-current={tab === currentTab ? "page" : undefined}
              className={cn(
                "inline-flex min-h-10 items-center justify-center rounded-md px-4 text-sm font-medium transition-colors",
                tab === currentTab ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-background hover:text-foreground",
              )}
            >
              {tab.label}
            </Link>
          ))}
        </div>
        <p className="type-small text-muted-foreground">{currentTab.hint}</p>
      </nav>

      <form method="get" className="grid gap-4 rounded-lg border bg-card p-4 sm:p-5" role="search" aria-label="Filtrer le journal">
        {filters.flux && <input type="hidden" name="flux" value={filters.flux} />}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Field
            name="q"
            label="Recherche dans le libellé"
            type="search"
            defaultValue={filters.q}
            placeholder="Ex. : carburant"
            className="min-w-0 flex-1"
          />
          <div className="flex gap-2">
            <Button type="submit" size="lg" className="flex-1 sm:flex-none">
              <Search aria-hidden />
              Filtrer
            </Button>
            {hasFilters && (
              <Button asChild size="lg" variant="ghost">
                <Link href={filters.flux ? `/transactions?flux=${filters.flux}` : "/transactions"}>Effacer</Link>
              </Button>
            )}
          </div>
        </div>

        <details className="group" open={advanced > 0 || undefined}>
          <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 rounded-md text-sm font-semibold text-heading outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
            <SlidersHorizontal aria-hidden className="size-4 text-brand" />
            Plus de filtres
            {advanced > 0 && (
              <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">
                {advanced} actif{advanced > 1 ? "s" : ""}
              </span>
            )}
            <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
          </summary>
          <div className="grid gap-4 pt-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            <Field name="du" label="Du" type="date" defaultValue={filters.du} />
            <Field name="au" label="Au" type="date" defaultValue={filters.au} />
            <SelectField
              name="compte"
              label="Compte"
              placeholder="Tous"
              defaultValue={filters.compte ?? ""}
              options={accounts.map((a) => ({ value: a.id, label: a.is_archived ? `${a.name} (archivé)` : a.name }))}
            />
            <SelectField
              name="type"
              label="Type"
              placeholder="Tous"
              defaultValue={filters.type ?? ""}
              options={[
                { value: "income", label: "Entrées" },
                { value: "expense", label: "Sorties" },
                { value: "transfer", label: "Virements internes" },
              ]}
            />
            <SelectField
              name="categorie"
              label="Catégorie"
              placeholder="Toutes"
              defaultValue={filters.categorie ?? ""}
              options={categories.map((c) => ({ value: c.id, label: c.name, group: c.type === "income" ? "Entrées" : "Sorties" }))}
            />
            <SelectField
              name="statut"
              label="Statut"
              placeholder="Tous"
              defaultValue={filters.statut ?? ""}
              options={[
                { value: "draft", label: "Brouillon" },
                { value: "pending_approval", label: "En attente" },
                { value: "approved", label: "Validée" },
                { value: "rejected", label: "Rejetée" },
              ]}
            />
            {seesAll && (
              <SelectField
                name="par"
                label="Collaborateur"
                placeholder="Tous"
                defaultValue={filters.par ?? ""}
                options={profiles.map((p) => ({ value: p.id, label: p.name }))}
              />
            )}
          </div>
        </details>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="type-body text-muted-foreground" aria-live="polite">
          {total === 0 ? "Aucune opération" : total === 1 ? "1 opération" : `${total.toLocaleString("fr-FR")} opérations`}
          {hasFilters && " correspondant aux filtres"}
        </p>
        {(canSheets || canPdf) && total > 0 && (
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto [&>a]:flex-1 sm:[&>a]:flex-none" role="group" aria-label="Exporter la sélection">
            <span className="type-small w-full text-muted-foreground sm:w-auto">Exporter la sélection :</span>
            {canSheets && (
              <>
                <Button asChild size="sm" variant="outline">
                  <a href={exportHref("csv")} download>
                    <FileText aria-hidden data-icon="inline-start" />
                    CSV
                  </a>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <a href={exportHref("xlsx")} download>
                    <FileSpreadsheet aria-hidden data-icon="inline-start" />
                    Excel
                  </a>
                </Button>
              </>
            )}
            {canPdf && (
              <Button asChild size="sm" variant="outline">
                <a href={exportHref("pdf")} download>
                  <FileDown aria-hidden data-icon="inline-start" />
                  PDF
                </a>
              </Button>
            )}
          </div>
        )}
      </div>

      {rows.length ? (
        <TransactionList rows={rows} showAuthor={seesAll} />
      ) : (
        <EmptyState title="Aucune opération">
          {hasFilters ? "Aucune opération ne correspond à ces filtres." : "Les opérations apparaîtront ici."}
        </EmptyState>
      )}

      {pageCount > 1 && <Pagination filters={filters} page={page} pageCount={pageCount} />}
    </div>
  );
}

function Pagination({ filters, page, pageCount }: { filters: JournalFilters; page: number; pageCount: number }) {
  const href = (p: number) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(filters)) if (v && k !== "page") params.set(k, String(v));
    if (p > 1) params.set("page", String(p));
    const qs = params.toString();
    return qs ? `/transactions?${qs}` : "/transactions";
  };
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-4">
      {page > 1 ? (
        <Button asChild variant="outline">
          <Link href={href(page - 1)} aria-label="Page précédente">
            <ChevronLeft aria-hidden />
            <span className="hidden sm:inline">Précédent</span>
          </Link>
        </Button>
      ) : (
        <span />
      )}
      <span className="type-small text-muted-foreground">
        Page {page} sur {pageCount}
      </span>
      {page < pageCount ? (
        <Button asChild variant="outline">
          <Link href={href(page + 1)} aria-label="Page suivante">
            <span className="hidden sm:inline">Suivant</span>
            <ChevronRight aria-hidden />
          </Link>
        </Button>
      ) : (
        <span />
      )}
    </nav>
  );
}
