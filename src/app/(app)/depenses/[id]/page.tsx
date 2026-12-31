import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { Flash } from "@/views/layout/flash";
import { PageHeader, TableSkeleton } from "@/views/layout/page-header";
import { isMissingReceipt } from "@/views/brand/transaction-parts";
import { AttachReceiptForm } from "@/views/treasury/attach-receipt-form";
import { ExpenseForm } from "@/views/treasury/expense-form";
import { accountOptions, categoryOptions } from "@/views/treasury/options";
import { DeleteDraftButton } from "@/views/treasury/transaction-actions";
import { TransactionDetail } from "@/views/treasury/transaction-detail";
import { loadMyExpense } from "@/server/controllers/expense.loaders";
import { todayIso } from "@/shared/format";

export const metadata: Metadata = { title: "Demande de dépense" };

export default function ExpensePage({ params, searchParams }: PageProps<"/depenses/[id]">) {
  return (
    <div className="mx-auto grid max-w-6xl gap-8">
      <Link href="/depenses" className="inline-flex min-h-10 w-fit items-center gap-2 text-sm font-medium text-brand hover:underline">
        <ArrowLeft aria-hidden className="size-4" />
        Mes demandes
      </Link>
      <Suspense>
        <Flash
          searchParams={searchParams}
          messages={{
            soumise: "Demande soumise : le Directeur financier va l'examiner.",
            enregistree: "Brouillon enregistré.",
            justifiee: "Justificatif enregistré. Merci !",
          }}
        />
      </Suspense>
      <Suspense fallback={<TableSkeleton rows={6} />}>
        <Expense params={params} />
      </Suspense>
    </div>
  );
}

async function Expense({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadMyExpense(id);
  if (!data) notFound();
  const { user, transaction, form } = data;

  if (form) {
    const { accounts, categories } = form;
    return (
      <div className="grid gap-8">
        <PageHeader
          overline="Brouillon"
          title="Modifier la demande"
          description="Ce brouillon n'est visible que par vous tant qu'il n'est pas soumis."
          actions={<DeleteDraftButton id={transaction.id} />}
        />
        <ExpenseForm
          userId={user.id}
          accounts={accountOptions(accounts)}
          categories={categoryOptions(categories)}
          today={todayIso()}
          initial={{
            id: transaction.id,
            account_id: transaction.account?.id ?? "",
            category_id: transaction.category?.id ?? null,
            amount: transaction.amount,
            transaction_date: transaction.transaction_date,
            notes: transaction.notes,
            receipt_path: transaction.receipt_path,
          }}
        />
      </div>
    );
  }

  return (
    <div className="grid max-w-3xl gap-8">
      <PageHeader overline="Demande de dépense" title={transaction.notes?.split("\n")[0]?.slice(0, 80) || "Demande"} />
      {isMissingReceipt(transaction) && <AttachReceiptForm id={transaction.id} userId={user.id} />}
      <TransactionDetail transaction={transaction} />
    </div>
  );
}
