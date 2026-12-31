import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { PageHeader, TableSkeleton } from "@/components/app/page-header";
import { InvoiceEditor } from "@/components/invoicing/invoice-editor";
import { requirePermission } from "@/lib/auth/dal";
import { getClients, getCompanySettings, getInvoice } from "@/lib/data/invoicing";
import { todayIso } from "@/lib/format";
import { DOC_LABEL } from "@/lib/invoicing/labels";

export const metadata: Metadata = { title: "Modifier le brouillon" };

type SP = Record<string, string | string[] | undefined>;

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

export default function EditInvoicePage({ params, searchParams }: PageProps<"/factures/[id]/modifier">) {
  return (
    <div className="mx-auto grid max-w-6xl gap-8">
      <Suspense fallback={<TableSkeleton rows={8} />}>
        <EditInvoice params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function EditInvoice({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  await requirePermission("invoices.manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [doc, clients, company, sp] = await Promise.all([getInvoice(id), getClients(), getCompanySettings(), searchParams]);
  if (!doc) notFound();
  if (doc.status !== "draft") redirect(`/factures/${id}`);
  const erreur = typeof sp.erreur === "string" ? sp.erreur.slice(0, 300) : undefined;

  return (
    <>
      <Link href={`/factures/${id}`} className="inline-flex min-h-10 w-fit items-center gap-2 text-sm font-medium text-brand hover:underline">
        <ArrowLeft aria-hidden className="size-4" />
        Retour au brouillon
      </Link>
      <PageHeader overline={DOC_LABEL[doc.type].one} title="Modifier le brouillon" />
      <InvoiceEditor
        type={doc.type}
        clients={clients.map((c) => ({ value: c.id, label: c.name }))}
        defaultTaxRate={Number(company?.default_tax_rate ?? 20)}
        defaultDelay={doc.type === "quote" ? (company?.quote_validity_days ?? 30) : (company?.payment_terms_days ?? 30)}
        today={todayIso()}
        errorMessage={erreur}
        initial={{
          id: doc.id,
          client_id: doc.client_id,
          currency: doc.currency,
          issue_date: doc.issue_date,
          delay_days: doc.due_date ? daysBetween(doc.issue_date, doc.due_date) : null,
          notes: doc.notes,
          items: doc.items.map((i) => ({
            description: i.description,
            quantity: Number(i.quantity),
            unit_price: Number(i.unit_price),
            tax_rate: Number(i.tax_rate),
            discount_rate: Number(i.discount_rate),
          })),
        }}
      />
    </>
  );
}
