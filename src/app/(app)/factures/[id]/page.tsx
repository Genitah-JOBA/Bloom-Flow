import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, ArrowRight, Download, FileText, Landmark, UserRound } from "lucide-react";
import { Flash } from "@/views/layout/flash";
import { PageHeader, TableSkeleton } from "@/views/layout/page-header";
import { DocStatusBadge } from "@/views/invoicing/doc-status";
import { DocumentActions } from "@/views/invoicing/document-actions";
import { DocumentView } from "@/views/invoicing/document-view";
import { accountOptions, categoryOptions } from "@/views/treasury/options";
import { Button } from "@/views/ui/button";
import { loadInvoice } from "@/server/controllers/invoice.loaders";
import { formatAmount, formatDate } from "@/shared/format";
import { DOC_LABEL } from "@/shared/invoicing/labels";

export const metadata: Metadata = { title: "Document" };

const FLASH = {
  enregistre: "Brouillon enregistré.",
  emis: "Document émis : son numéro est définitif.",
  accepte: "Devis marqué comme accepté. Vous pouvez le convertir en facture.",
  refuse: "Devis marqué comme refusé.",
  annule: "Document annulé.",
  converti: "Facture créée à partir du devis (brouillon). Vérifiez-la puis émettez-la.",
  paye: "Encaissement enregistré : la facture est payée et le compte crédité.",
};

export default function InvoicePage({ params, searchParams }: PageProps<"/factures/[id]">) {
  return (
    <div className="mx-auto grid max-w-6xl gap-8">
      <Link href="/factures" className="inline-flex min-h-10 w-fit items-center gap-2 text-sm font-medium text-brand hover:underline">
        <ArrowLeft aria-hidden className="size-4" />
        Devis et factures
      </Link>
      <Suspense>
        <Flash searchParams={searchParams} messages={FLASH} />
      </Suspense>
      <Suspense fallback={<TableSkeleton rows={10} />}>
        <InvoiceDetailView params={params} />
      </Suspense>
    </div>
  );
}

async function InvoiceDetailView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadInvoice(id);
  if (!data) notFound();
  const { doc, company, today, status, payable: canPay, accounts, categories } = data;
  const label = DOC_LABEL[doc.type];
  const incomeCategories = categoryOptions(categories);
  const defaultCategory = categories.find((c) => c.name === "Ventes et prestations")?.id ?? incomeCategories[0]?.value;
  const title = doc.invoice_number ?? `${label.one} — brouillon`;

  return (
    <div className="grid gap-8">
      <PageHeader
        overline={label.one}
        title={title}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <DocStatusBadge type={doc.type} status={status} />
            <span>
              {doc.client.name} · {formatAmount(doc.total_ttc, { currency: doc.currency })} TTC
            </span>
          </span>
        }
        actions={
          doc.invoice_number ? (
            <Button asChild variant="outline" size="lg">
              <a href={`/factures/${doc.id}/pdf`} target="_blank" rel="noopener">
                <Download aria-hidden />
                Télécharger le PDF
              </a>
            </Button>
          ) : undefined
        }
      />

      <DocumentActions
        id={doc.id}
        type={doc.type}
        status={status}
        number={doc.invoice_number}
        converted={!!doc.converted}
        amountLabel={formatAmount(doc.total_ttc, { currency: doc.currency })}
        accounts={accountOptions(accounts)}
        categories={incomeCategories}
        defaultCategory={defaultCategory}
        today={today}
        issueDate={doc.issue_date}
      />

      <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <li>
          <Link href={`/clients/${doc.client.id}`} className="inline-flex min-h-10 items-center gap-2 font-medium text-brand hover:underline">
            <UserRound aria-hidden className="size-4" />
            Fiche client
          </Link>
        </li>
        {doc.quote && (
          <li>
            <Link href={`/factures/${doc.quote.id}`} className="inline-flex min-h-10 items-center gap-2 font-medium text-brand hover:underline">
              <FileText aria-hidden className="size-4" />
              Devis d&apos;origine {doc.quote.invoice_number}
            </Link>
          </li>
        )}
        {doc.converted && (
          <li>
            <Link href={`/factures/${doc.converted.id}`} className="inline-flex min-h-10 items-center gap-2 font-medium text-brand hover:underline">
              <ArrowRight aria-hidden className="size-4" />
              Facture {doc.converted.invoice_number ?? "(brouillon)"}
            </Link>
          </li>
        )}
        {doc.payment && (
          <li>
            <Link href={`/transactions/${doc.payment.id}`} className="inline-flex min-h-10 items-center gap-2 font-medium text-brand hover:underline">
              <Landmark aria-hidden className="size-4" />
              Encaissé le {formatDate(doc.payment.transaction_date)} sur {doc.payment.account_name}
            </Link>
          </li>
        )}
      </ul>

      {canPay && !accounts.some((a) => !a.is_archived) && (
        <p className="type-small rounded-md border border-sable bg-card px-3 py-2.5 text-brand">
          Aucun compte actif en {doc.currency} : créez-en un dans « Comptes et catégories » pour enregistrer l&apos;encaissement.
        </p>
      )}

      <DocumentView doc={doc} company={company} />
    </div>
  );
}
