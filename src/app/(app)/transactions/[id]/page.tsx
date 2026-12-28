import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { Flash } from "@/components/app/flash";
import { PageHeader, TableSkeleton } from "@/components/app/page-header";
import { TYPE_LABELS } from "@/components/bloomflow/transaction-parts";
import { ApprovalActions, ReverseDialog } from "@/components/treasury/transaction-actions";
import { TransactionDetail } from "@/components/treasury/transaction-detail";
import { requireUser } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";
import { getTransaction } from "@/lib/data/treasury";
import { formatAmount, formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Opération" };

export default function TransactionPage({ params, searchParams }: PageProps<"/transactions/[id]">) {
  return (
    <div className="mx-auto grid max-w-3xl gap-8">
      <Link href="/transactions" className="inline-flex min-h-10 w-fit items-center gap-2 text-sm font-medium text-brand hover:underline">
        <ArrowLeft aria-hidden className="size-4" />
        Journal des opérations
      </Link>
      <Suspense>
        <Flash
          searchParams={searchParams}
          messages={{
            enregistree: "Opération enregistrée : les soldes ont été mis à jour.",
            contrepassee: "Contre-passation enregistrée : l'effet de l'opération d'origine est annulé.",
          }}
        />
      </Suspense>
      <Suspense fallback={<TableSkeleton rows={6} />}>
        <Transaction params={params} />
      </Suspense>
    </div>
  );
}

async function Transaction({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user] = await Promise.all([params, requireUser()]);
  if (!can(user.role, "transactions.viewAll") && !can(user.role, "transactions.viewOwn")) notFound();
  // La RLS ne renvoie que ce que l'utilisateur a le droit de voir.
  const t = /^[0-9a-f-]{36}$/i.test(id) ? await getTransaction(id) : null;
  if (!t) notFound();

  const summary = `${TYPE_LABELS[t.type]} du ${formatDate(t.transaction_date)}, ${formatAmount(t.amount, { currency: t.currency })}`;
  const canReverse =
    can(user.role, "treasury.record") && t.status === "approved" && !t.reverses_id && !t.reversed_by_id;
  const canApprove = can(user.role, "expenses.approve") && t.status === "pending_approval";

  return (
    <div className="grid gap-8">
      <PageHeader
        overline={TYPE_LABELS[t.type]}
        title={t.notes?.split("\n")[0]?.slice(0, 80) || "Opération"}
        actions={canReverse ? <ReverseDialog id={t.id} summary={summary} /> : undefined}
      />
      {canApprove && (
        <div className="rounded-lg border bg-card p-4">
          <ApprovalActions id={t.id} label={summary} />
        </div>
      )}
      <TransactionDetail transaction={t} />
    </div>
  );
}
