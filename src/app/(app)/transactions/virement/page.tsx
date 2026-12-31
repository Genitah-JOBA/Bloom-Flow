import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { EmptyState, PageHeader, TableSkeleton } from "@/views/layout/page-header";
import { TransferForm } from "@/views/treasury/movement-forms";
import { accountOptions } from "@/views/treasury/options";
import { loadTransferForm } from "@/server/controllers/transaction.loaders";
import { todayIso } from "@/shared/format";

export const metadata: Metadata = { title: "Nouveau virement interne" };

export default function NewTransferPage() {
  return (
    <div className="mx-auto grid max-w-6xl gap-8">
      <Link href="/transactions" className="inline-flex min-h-10 w-fit items-center gap-2 text-sm font-medium text-brand hover:underline">
        <ArrowLeft aria-hidden className="size-4" />
        Journal des opérations
      </Link>
      <PageHeader
        overline="Trésorerie"
        title="Nouveau virement interne"
        description="Transfert entre deux comptes d'Oddity in Bloom (ex. : retrait banque vers caisse). Il n'a aucun effet sur le chiffre d'affaires ni sur les charges."
      />
      <Suspense fallback={<TableSkeleton rows={4} />}>
        <Form />
      </Suspense>
    </div>
  );
}

async function Form() {
  const accounts = await loadTransferForm();
  if (accounts.length < 2) {
    return (
      <EmptyState title="Il faut au moins deux comptes">
        Créez-les dans <Link href="/comptes" className="text-brand underline">Comptes et catégories</Link>.
      </EmptyState>
    );
  }
  return <TransferForm accounts={accountOptions(accounts)} today={todayIso()} />;
}
