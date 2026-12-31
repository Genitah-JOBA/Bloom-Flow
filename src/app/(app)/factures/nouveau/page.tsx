import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, UserPlus } from "lucide-react";
import { EmptyState, PageHeader, TableSkeleton } from "@/components/app/page-header";
import { InvoiceEditor } from "@/components/invoicing/invoice-editor";
import { Button } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth/dal";
import { getClients, getCompanySettings } from "@/lib/data/invoicing";
import { todayIso } from "@/lib/format";
import { DOC_LABEL } from "@/lib/invoicing/labels";
import type { InvoiceType } from "@/lib/supabase/database.types";

export const metadata: Metadata = { title: "Nouveau document" };

type SP = Record<string, string | string[] | undefined>;

export default function NewInvoicePage({ searchParams }: PageProps<"/factures/nouveau">) {
  return (
    <div className="mx-auto grid max-w-6xl gap-8">
      <Link href="/factures" className="inline-flex min-h-10 w-fit items-center gap-2 text-sm font-medium text-brand hover:underline">
        <ArrowLeft aria-hidden className="size-4" />
        Devis et factures
      </Link>
      <Suspense fallback={<TableSkeleton rows={8} />}>
        <NewInvoice searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NewInvoice({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePermission("invoices.manage");
  const sp = await searchParams;
  const type: InvoiceType = sp.type === "quote" ? "quote" : "invoice";
  const clientParam = typeof sp.client === "string" ? sp.client : undefined;
  const [clients, company] = await Promise.all([getClients(), getCompanySettings()]);
  const label = DOC_LABEL[type];

  const header = (
    <PageHeader
      overline="Facturation"
      title={type === "quote" ? "Nouveau devis" : "Nouvelle facture"}
      description={`Le numéro est attribué à l'émission : tant qu'il est en brouillon, ${label.the} reste modifiable.`}
    />
  );

  if (!clients.length) {
    return (
      <>
        {header}
        <EmptyState title="Aucun client">
          <p>Créez d&apos;abord le client à facturer (raison sociale, NIF, STAT, RCS).</p>
          <Button asChild className="mt-4">
            <Link href={`/clients/nouveau?next=${type === "quote" ? "devis" : "facture"}`}>
              <UserPlus aria-hidden />
              Nouveau client
            </Link>
          </Button>
        </EmptyState>
      </>
    );
  }

  return (
    <>
      {header}
      <InvoiceEditor
        type={type}
        clients={clients.map((c) => ({ value: c.id, label: c.name }))}
        defaultClientId={clients.some((c) => c.id === clientParam) ? clientParam : undefined}
        defaultTaxRate={Number(company?.default_tax_rate ?? 20)}
        defaultDelay={type === "quote" ? (company?.quote_validity_days ?? 30) : (company?.payment_terms_days ?? 30)}
        today={todayIso()}
      />
    </>
  );
}
