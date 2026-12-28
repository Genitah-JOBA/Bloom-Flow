import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FileText, TriangleAlert } from "lucide-react";
import { EmptyState, PageHeader, TableSkeleton } from "@/components/app/page-header";
import { CategoryChip, TransactionAmount, TransactionDate } from "@/components/bloomflow/transaction-parts";
import { ApprovalActions } from "@/components/treasury/transaction-actions";
import { requirePermission } from "@/lib/auth/dal";
import { getAccounts, getPendingExpenses } from "@/lib/data/treasury";
import { formatAmount, formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Validation des dépenses" };

export default function ApprovalsPage() {
  return (
    <div className="mx-auto grid max-w-5xl gap-8">
      <PageHeader
        overline="Directeur financier"
        title="Validation des dépenses"
        description="Les demandes en attente, de la plus ancienne à la plus récente. Une validation débite immédiatement le compte ; un rejet exige un motif."
      />
      <Suspense fallback={<TableSkeleton rows={4} />}>
        <Queue />
      </Suspense>
    </div>
  );
}

async function Queue() {
  await requirePermission("expenses.approve");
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
