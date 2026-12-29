import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { Flash } from "@/components/app/flash";
import { PageHeader, TableSkeleton } from "@/components/app/page-header";
import { isMissingReceipt } from "@/components/bloomflow/transaction-parts";
import { AttachReceiptForm } from "@/components/treasury/attach-receipt-form";
import { ExpenseForm } from "@/components/treasury/expense-form";
import { accountOptions, categoryOptions } from "@/components/treasury/options";
import { DeleteDraftButton } from "@/components/treasury/transaction-actions";
import { TransactionDetail } from "@/components/treasury/transaction-detail";
import { requirePermission } from "@/lib/auth/dal";
import { getAccounts, getCategories, getTransaction } from "@/lib/data/treasury";
import { todayIso } from "@/lib/format";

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
  const [{ id }, user] = await Promise.all([params, requirePermission("expenses.submit")]);
  const transaction = /^[0-9a-f-]{36}$/i.test(id) ? await getTransaction(id) : null;
  if (!transaction || transaction.type !== "expense" || transaction.created_by.id !== user.id) notFound();

  if (transaction.status === "draft") {
    const [accounts, categories] = await Promise.all([getAccounts(), getCategories({ type: "expense" })]);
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
