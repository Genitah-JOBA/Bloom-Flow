import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { EmptyState, PageHeader, TableSkeleton } from "@/components/app/page-header";
import { IncomeForm } from "@/components/treasury/movement-forms";
import { accountOptions, categoryOptions } from "@/components/treasury/options";
import { requirePermission } from "@/lib/auth/dal";
import { getAccounts, getCategories } from "@/lib/data/treasury";
import { todayIso } from "@/lib/format";

export const metadata: Metadata = { title: "Nouvelle entrée" };

export default function NewIncomePage() {
  return (
    <div className="mx-auto grid max-w-6xl gap-8">
      <Link href="/transactions" className="inline-flex min-h-10 w-fit items-center gap-2 text-sm font-medium text-brand hover:underline">
        <ArrowLeft aria-hidden className="size-4" />
        Journal des opérations
      </Link>
      <PageHeader
        overline="Trésorerie"
        title="Nouvelle entrée"
        description="Encaissement, apport ou remboursement reçu. L'entrée est enregistrée comme validée et crédite le compte immédiatement."
      />
      <Suspense fallback={<TableSkeleton rows={4} />}>
        <Form />
      </Suspense>
    </div>
  );
}

async function Form() {
  await requirePermission("treasury.record");
  const [accounts, categories] = await Promise.all([getAccounts(), getCategories({ type: "income" })]);
  if (!accounts.length || !categories.length) {
    return (
      <EmptyState title="Configuration incomplète">
        Créez au moins un compte et une catégorie d&apos;entrée dans <Link href="/comptes" className="text-brand underline">Comptes et catégories</Link>.
      </EmptyState>
    );
  }
  return <IncomeForm accounts={accountOptions(accounts)} categories={categoryOptions(categories)} today={todayIso()} />;
}
