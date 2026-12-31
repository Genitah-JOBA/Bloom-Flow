import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { EmptyState, PageHeader, TableSkeleton } from "@/views/layout/page-header";
import { ExpenseForm } from "@/views/treasury/expense-form";
import { accountOptions, categoryOptions } from "@/views/treasury/options";
import { loadExpenseForm } from "@/server/controllers/expense.loaders";
import { todayIso } from "@/shared/format";

export const metadata: Metadata = { title: "Nouvelle demande de dépense" };

export default function NewExpensePage() {
  return (
    <div className="mx-auto grid max-w-6xl gap-8">
      <Link href="/depenses" className="inline-flex min-h-10 w-fit items-center gap-2 text-sm font-medium text-brand hover:underline">
        <ArrowLeft aria-hidden className="size-4" />
        Mes demandes
      </Link>
      <PageHeader
        overline="Dépenses"
        title="Nouvelle demande"
        description="Le justificatif est obligatoire. Vous pouvez enregistrer un brouillon et le soumettre plus tard."
      />
      <Suspense fallback={<TableSkeleton rows={4} />}>
        <NewExpense />
      </Suspense>
    </div>
  );
}

async function NewExpense() {
  const { user, accounts, categories } = await loadExpenseForm();

  if (!accounts.length || !categories.length) {
    return (
      <EmptyState title="Configuration incomplète">
        Il faut au moins un compte actif et une catégorie de dépense. Le Directeur financier les crée dans « Comptes et
        catégories ».
      </EmptyState>
    );
  }

  return (
    <ExpenseForm
      userId={user.id}
      accounts={accountOptions(accounts)}
      categories={categoryOptions(categories)}
      today={todayIso()}
    />
  );
}
