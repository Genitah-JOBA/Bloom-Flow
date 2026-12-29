import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowDownLeft, ArrowLeftRight, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { EmptyState, PageHeader, TableSkeleton } from "@/components/app/page-header";
import { StatusBadge } from "@/components/bloomflow/status-badge";
import {
  AccountFlow,
  CategoryChip,
  isMissingReceipt,
  MissingReceiptBadge,
  TransactionAmount,
  TransactionDate,
  TransactionTypeLabel,
} from "@/components/bloomflow/transaction-parts";
import { Field, SelectField } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";
import { getAccountLabels, getCategories, getProfiles, getTransactions } from "@/lib/data/treasury";
import { journalFiltersSchema, type JournalFilters } from "@/lib/validation/treasury";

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
  const user = await requireUser();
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
            <Button asChild size="lg">
              <Link href="/transactions/entree">
                <ArrowDownLeft aria-hidden />
                Nouvelle entrée
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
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

function single(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value || undefined;
}

async function Journal({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUser();
  if (!can(user.role, "transactions.viewAll") && !can(user.role, "transactions.viewOwn")) {
    return <EmptyState title="Accès refusé">Votre rôle ne donne pas accès au journal.</EmptyState>;
  }
  const raw = await searchParams;
  const filters = journalFiltersSchema.parse(Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, single(v)])));
  const seesAll = can(user.role, "transactions.viewAll");

  const [{ rows, total, page, pageCount }, accounts, categories, profiles] = await Promise.all([
    getTransactions(filters),
    getAccountLabels(),
    getCategories({ includeArchived: true }),
    seesAll ? getProfiles() : Promise.resolve([]),
  ]);
  const hasFilters = Object.entries(filters).some(([k, v]) => k !== "page" && v);

  return (
    <div className="grid gap-6">
      <form method="get" className="grid gap-4 rounded-lg border bg-card p-5" role="search" aria-label="Filtrer le journal">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field name="q" label="Recherche dans le libellé" type="search" defaultValue={filters.q} placeholder="Ex. : carburant" />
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
        <div className="flex flex-wrap gap-3">
          <Button type="submit">
            <Search aria-hidden />
            Filtrer
          </Button>
          {hasFilters && (
            <Button asChild variant="ghost">
              <Link href="/transactions">Effacer les filtres</Link>
            </Button>
          )}
        </div>
      </form>

      <p className="type-body text-muted-foreground" aria-live="polite">
        {total === 0 ? "Aucune opération" : total === 1 ? "1 opération" : `${total.toLocaleString("fr-FR")} opérations`}
        {hasFilters && " correspondant aux filtres"}
      </p>

      {rows.length ? (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Libellé</TableHead>
                <TableHead>Catégorie</TableHead>
                <TableHead>Compte</TableHead>
                <TableHead className="text-right">Montant</TableHead>
                <TableHead>Statut</TableHead>
                {seesAll && <TableHead>Saisie par</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((t) => (
                <TableRow key={t.id} className="relative">
                  <TableCell>
                    <TransactionDate value={t.transaction_date} />
                  </TableCell>
                  <TableCell>
                    <TransactionTypeLabel type={t.type} reversal={Boolean(t.reverses_id)} />
                  </TableCell>
                  <TableCell className="max-w-72">
                    <Link
                      href={`/transactions/${t.id}`}
                      className="line-clamp-1 font-medium after:absolute after:inset-0 hover:underline"
                    >
                      {t.notes || "Sans libellé"}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <CategoryChip category={t.category} />
                  </TableCell>
                  <TableCell>
                    <AccountFlow transaction={t} />
                  </TableCell>
                  <TableCell className="text-right">
                    <TransactionAmount transaction={t} />
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1.5">
                      <StatusBadge status={t.status} />
                      {isMissingReceipt(t) && <MissingReceiptBadge />}
                    </div>
                  </TableCell>
                  {seesAll && <TableCell className="whitespace-nowrap">{t.created_by.name}</TableCell>}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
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
          <Link href={href(page - 1)}>
            <ChevronLeft aria-hidden />
            Précédent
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
          <Link href={href(page + 1)}>
            Suivant
            <ChevronRight aria-hidden />
          </Link>
        </Button>
      ) : (
        <span />
      )}
    </nav>
  );
}
