import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft, ChevronRight, FileText, Paperclip, TriangleAlert } from "lucide-react";
import { EmptyState, PageHeader, TableSkeleton } from "@/components/app/page-header";
import { StatusBadge } from "@/components/bloomflow/status-badge";
import {
  CategoryChip,
  isMissingReceipt,
  MissingReceiptBadge,
  TransactionAmount,
  TransactionDate,
} from "@/components/bloomflow/transaction-parts";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ApprovalActions } from "@/components/treasury/transaction-actions";
import { requirePermission } from "@/lib/auth/dal";
import {
  getAccounts,
  getApprovalCounts,
  getDecidedExpenses,
  getMissingReceipts,
  getPendingExpenses,
  type TransactionView,
} from "@/lib/data/treasury";
import { cn } from "@/lib/utils";
import { formatAmount, formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Validation des dépenses" };

type Tab = "attente" | "validees" | "rejetees";

function first(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

function readParams(sp: Record<string, string | string[] | undefined>) {
  const raw = first(sp.onglet);
  const tab: Tab = raw === "validees" || raw === "rejetees" ? raw : "attente";
  const page = Math.min(10000, Math.max(1, Number.parseInt(first(sp.page) ?? "1", 10) || 1));
  const missingOnly = tab === "validees" && first(sp.justificatif) === "manquant";
  return { tab, page, missingOnly };
}

function href(tab: Tab, extra: Record<string, string> = {}) {
  const params = new URLSearchParams(tab === "attente" ? extra : { onglet: tab, ...extra });
  const qs = params.toString();
  return qs ? `/validation?${qs}` : "/validation";
}

export default function ApprovalsPage({ searchParams }: PageProps<"/validation">) {
  return (
    <div className="mx-auto grid max-w-6xl gap-8">
      <PageHeader
        overline="Directeur financier"
        title="Validation des dépenses"
        description="Les demandes en attente, et l'historique des demandes validées ou rejetées. Une validation débite immédiatement le compte ; un rejet exige un motif."
      />
      <Suspense fallback={<TableSkeleton rows={4} />}>
        <Approvals searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Approvals({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requirePermission("expenses.approve");
  const [{ tab, page, missingOnly }, counts] = await Promise.all([searchParams.then(readParams), getApprovalCounts()]);
  const tabs: { id: Tab; label: string; count: number }[] = [
    { id: "attente", label: "En attente", count: counts.pending },
    { id: "validees", label: "Validées", count: counts.approved },
    { id: "rejetees", label: "Rejetées", count: counts.rejected },
  ];

  return (
    <div className="grid gap-6">
      <nav aria-label="Demandes par statut" className="flex gap-1 overflow-x-auto border-b">
        {tabs.map((t) => (
          <Link
            key={t.id}
            href={href(t.id)}
            aria-current={tab === t.id ? "page" : undefined}
            className={cn(
              "-mb-px inline-flex min-h-11 items-center gap-2 border-b-2 px-4 text-sm font-medium whitespace-nowrap",
              tab === t.id ? "border-brand text-heading" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
            <span className="type-amount rounded-full bg-muted px-2 py-0.5 text-xs">{t.count}</span>
          </Link>
        ))}
      </nav>
      {tab === "attente" && <Queue />}
      {tab === "validees" && <Decided status="approved" page={page} missingOnly={missingOnly} />}
      {tab === "rejetees" && <Decided status="rejected" page={page} missingOnly={false} />}
    </div>
  );
}

async function Queue() {
  const [pending, accounts] = await Promise.all([getPendingExpenses(), getAccounts({ includeArchived: true })]);
  const balances = new Map(accounts.map((a) => [a.id, a]));

  if (!pending.length) {
    return <EmptyState title="Aucune demande en attente">Toutes les demandes ont été traitées.</EmptyState>;
  }

  return (
    <div className="grid gap-4">
      <p className="type-body text-muted-foreground" aria-live="polite">
        {pending.length === 1 ? "1 demande en attente" : `${pending.length} demandes en attente`}
      </p>
      <ul className="grid gap-4">
        {pending.map((t) => {
          const account = t.account ? balances.get(t.account.id) : undefined;
          const after = account ? Number(account.balance) - t.amount : null;
          const label = `${t.created_by.name}, ${formatAmount(t.amount, { currency: t.currency })}`;
          return (
            <li key={t.id} className="grid gap-5 rounded-xl border bg-card p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="type-eyebrow text-muted-foreground">
                    {t.created_by.name} · soumise le {formatDateTime(t.created_at)}
                  </p>
                  <p className="mt-2 font-semibold whitespace-pre-line text-foreground">{t.notes}</p>
                </div>
                <TransactionAmount transaction={t} className="type-amount-xl text-heading" />
              </div>

              <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <dt className="text-muted-foreground">Date de la dépense</dt>
                  <dd className="font-medium">
                    <TransactionDate value={t.transaction_date} />
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Catégorie</dt>
                  <dd className="font-medium">
                    <CategoryChip category={t.category} />
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Compte imputé</dt>
                  <dd className="font-medium">{t.account?.name ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Solde après validation</dt>
                  <dd className="type-amount">
                    {after === null || !account ? "—" : formatAmount(after, { currency: account.currency })}
                  </dd>
                </div>
              </dl>

              {after !== null && after < 0 && (
                <p role="note" className="type-small flex gap-2 rounded-md bg-negative-bg px-3 py-2.5 text-negative">
                  <TriangleAlert aria-hidden className="size-4 shrink-0 translate-y-px" />
                  Solde insuffisant : le compte « {t.account?.name} » passerait en négatif.
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-4">
                <div className="flex flex-wrap gap-4">
                  {!t.receipt_path && (
                    <span className="inline-flex min-h-10 items-center gap-2 text-sm text-muted-foreground">
                      <Paperclip aria-hidden className="size-4" />
                      Sans justificatif : accord préalable, reçu joint après l&apos;achat
                    </span>
                  )}
                  {t.receipt_path && (
                    <a
                      href={`/justificatifs/${t.receipt_path}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-brand underline-offset-4 hover:underline"
                    >
                      <FileText aria-hidden className="size-4" />
                      Voir le justificatif
                    </a>
                  )}
                  <Link
                    href={`/transactions/${t.id}`}
                    className="inline-flex min-h-10 items-center text-sm font-medium text-brand underline-offset-4 hover:underline"
                  >
                    Fiche complète
                  </Link>
                </div>
                <ApprovalActions id={t.id} label={label} />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

async function Decided({
  status,
  page,
  missingOnly,
}: {
  status: "approved" | "rejected";
  page: number;
  missingOnly: boolean;
}) {
  const tab: Tab = status === "approved" ? "validees" : "rejetees";
  const [result, missing] = await Promise.all([
    missingOnly ? null : getDecidedExpenses(status, page),
    status === "approved" ? getMissingReceipts() : null,
  ]);
  const rows = missingOnly ? (missing ?? []) : (result?.rows ?? []);

  return (
    <div className="grid gap-4">
      {missing && (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtre des justificatifs">
          <Button asChild size="sm" variant={missingOnly ? "outline" : "default"}>
            <Link href={href("validees")} aria-current={missingOnly ? undefined : "true"}>
              Toutes
            </Link>
          </Button>
          <Button asChild size="sm" variant={missingOnly ? "default" : "outline"}>
            <Link href={href("validees", { justificatif: "manquant" })} aria-current={missingOnly ? "true" : undefined}>
              <Paperclip aria-hidden data-icon="inline-start" />
              Justificatif manquant ({missing.length})
            </Link>
          </Button>
        </div>
      )}

      {!rows.length ? (
        <EmptyState
          title={
            missingOnly
              ? "Aucun justificatif manquant"
              : status === "approved"
                ? "Aucune demande validée"
                : "Aucune demande rejetée"
          }
        >
          {missingOnly
            ? "Tous les reçus des dépenses validées ont été joints."
            : "Les demandes apparaîtront ici après votre décision."}
        </EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Décision</TableHead>
                <TableHead>Demandeur</TableHead>
                <TableHead>Motif</TableHead>
                <TableHead>Compte</TableHead>
                <TableHead className="text-right">Montant</TableHead>
                <TableHead>{status === "approved" ? "Statut" : "Motif du rejet"}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((t) => (
                <DecidedRow key={t.id} t={t} />
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {result && result.pageCount > 1 && <Pagination tab={tab} page={result.page} pageCount={result.pageCount} />}
    </div>
  );
}

function DecidedRow({ t }: { t: TransactionView }) {
  return (
    <TableRow className="relative align-top">
      <TableCell className="whitespace-nowrap">
        {t.approved_at ? formatDateTime(t.approved_at) : "—"}
        {t.approved_by && <span className="type-small block text-muted-foreground">par {t.approved_by.name}</span>}
      </TableCell>
      <TableCell className="whitespace-nowrap">{t.created_by.name}</TableCell>
      <TableCell className="max-w-72">
        <Link href={`/transactions/${t.id}`} className="line-clamp-2 font-medium after:absolute after:inset-0 hover:underline">
          {t.notes || "Sans motif"}
        </Link>
        <span className="type-small text-muted-foreground">
          Dépense du <TransactionDate value={t.transaction_date} />
        </span>
      </TableCell>
      <TableCell>{t.account?.name ?? "—"}</TableCell>
      <TableCell className="text-right">
        <TransactionAmount transaction={t} />
      </TableCell>
      <TableCell className={t.status === "rejected" ? "max-w-80" : undefined}>
        {t.status === "rejected" ? (
          <span className="line-clamp-3 whitespace-pre-line">{t.rejection_reason}</span>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {t.reversed_by_id ? <StatusBadge status="transfer" label="Contre-passée" /> : <StatusBadge status="approved" />}
            {isMissingReceipt(t) && <MissingReceiptBadge />}
          </div>
        )}
      </TableCell>
    </TableRow>
  );
}

function Pagination({ tab, page, pageCount }: { tab: Tab; page: number; pageCount: number }) {
  const to = (p: number) => href(tab, p > 1 ? { page: String(p) } : {});
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-4">
      {page > 1 ? (
        <Button asChild variant="outline">
          <Link href={to(page - 1)}>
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
          <Link href={to(page + 1)}>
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
