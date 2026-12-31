import { requirePermission } from "@/lib/auth/dal";
import { getCompanySettings, getInvoice } from "@/lib/data/invoicing";
import { DOC_LABEL } from "@/lib/invoicing/labels";
import { renderInvoicePdf } from "@/lib/invoicing/pdf";

/** PDF d'un devis ou d'une facture, généré à la demande (jamais stocké). */
export async function GET(_request: Request, { params }: RouteContext<"/factures/[id]/pdf">) {
  await requirePermission("invoices.manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Document introuvable", { status: 404 });

  const [doc, company] = await Promise.all([getInvoice(id), getCompanySettings()]);
  if (!doc) return new Response("Document introuvable", { status: 404 });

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
