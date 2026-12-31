import { loadInvoicePdf } from "@/server/controllers/invoice.loaders";
import { DOC_LABEL } from "@/shared/invoicing/labels";
import { renderInvoicePdf } from "@/views/pdf/invoice-document";

/** PDF d'un devis ou d'une facture, généré à la demande (jamais stocké). */
export async function GET(_request: Request, { params }: RouteContext<"/factures/[id]/pdf">) {
  const { id } = await params;
  const data = await loadInvoicePdf(id);
  if (!data) return new Response("Document introuvable", { status: 404 });

  const { doc, company } = data;
  const pdf = await renderInvoicePdf(doc, company);
  const name = `${doc.invoice_number ?? `${DOC_LABEL[doc.type].one}-brouillon`}.pdf`.replace(/[^\w.-]+/g, "-");
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
