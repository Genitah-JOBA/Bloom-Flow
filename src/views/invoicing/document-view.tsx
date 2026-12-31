import { Logo } from "@/views/brand/logo";
import type { CompanySettings, InvoiceDetail } from "@/shared/types/domain";
import { formatAmount, formatDate, formatPercent, formatQuantity } from "@/shared/format";
import { DOC_LABEL, fiscalLine } from "@/shared/invoicing/labels";
import { documentTotals } from "@/shared/invoicing/totals";

/**
 * Aperçu à l'écran du devis ou de la facture, mis en page comme le PDF.
 * Feuille Crème claire, filets Sable, titres Libre Baskerville, montants Inter.
 */
export function DocumentView({ doc, company }: { doc: InvoiceDetail; company: CompanySettings | null }) {
  const label = DOC_LABEL[doc.type];
  const totals = documentTotals(
    doc.items.map((i) => ({
      ...i,
      quantity: Number(i.quantity),
      unit_price: Number(i.unit_price),
      tax_rate: Number(i.tax_rate),
      discount_rate: Number(i.discount_rate),
    })),
  );
  const money = (n: number) => formatAmount(n, { currency: doc.currency });
  const hasDiscount = doc.items.some((i) => Number(i.discount_rate) > 0);
  const issuer = company ?? null;

  return (
    <article
      className="overflow-hidden rounded-xl border bg-background shadow-[0_1px_0_var(--color-sable)]"
      aria-label={`Aperçu ${label.the}`}
    >
      <div className="h-2 bg-espresso" aria-hidden />
      <div className="grid gap-10 p-6 sm:p-10">
        {/* En-tête : émetteur + titre */}
        <header className="flex flex-wrap items-start justify-between gap-8">
          <div className="grid gap-3">
            <Logo size="md" />
            <div className="type-small grid gap-0.5 text-muted-foreground">
              <p className="font-semibold text-foreground">{issuer?.legal_name ?? "Oddity in Bloom"}</p>
              {issuer?.address && <p className="whitespace-pre-line">{issuer.address}</p>}
              {[issuer?.phone, issuer?.email].filter(Boolean).length > 0 && (
                <p>{[issuer?.phone, issuer?.email].filter(Boolean).join(" · ")}</p>
              )}
              {issuer && fiscalLine(issuer) && <p>{fiscalLine(issuer)}</p>}
            </div>
          </div>
          <div className="text-right">
            <p className="font-heading text-3xl font-bold text-heading">{label.one}</p>
            <p className="type-amount mt-1 text-lg text-brand">{doc.invoice_number ?? "Brouillon — sans numéro"}</p>
            <dl className="type-small mt-3 grid grid-cols-[auto_auto] justify-end gap-x-4 gap-y-0.5 text-muted-foreground">
              <dt>Date</dt>
              <dd className="text-foreground">{formatDate(doc.issue_date)}</dd>
              {doc.due_date && (
                <>
                  <dt>{doc.type === "quote" ? "Valable jusqu'au" : "Échéance"}</dt>
                  <dd className="text-foreground">{formatDate(doc.due_date)}</dd>
                </>
              )}
              {doc.quote && (
                <>
                  <dt>Devis</dt>
                  <dd className="text-foreground">{doc.quote.invoice_number}</dd>
                </>
              )}
            </dl>
          </div>
        </header>

        {/* Client */}
        <section aria-label="Client" className="ml-auto w-full max-w-sm rounded-lg border bg-card p-4">
          <p className="type-eyebrow text-muted-foreground">{doc.type === "quote" ? "Destinataire" : "Facturé à"}</p>
          <p className="mt-1 font-semibold text-heading">{doc.client.name}</p>
          <div className="type-small mt-1 grid gap-0.5 text-muted-foreground">
            {doc.client.contact_name && <p>À l&apos;attention de {doc.client.contact_name}</p>}
            {doc.client.address && <p className="whitespace-pre-line">{doc.client.address}</p>}
            {[doc.client.phone, doc.client.email].filter(Boolean).length > 0 && (
              <p>{[doc.client.phone, doc.client.email].filter(Boolean).join(" · ")}</p>
            )}
            {fiscalLine(doc.client) && <p>{fiscalLine(doc.client)}</p>}
          </div>
        </section>

        {/* Lignes */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] text-sm">
            <thead>
              <tr className="border-b-2 border-espresso text-left text-xs tracking-wide text-muted-foreground uppercase">
                <th scope="col" className="py-2 pr-4 font-medium">
                  Désignation
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Qté
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  PU HT
                </th>
                {hasDiscount && (
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Remise
                  </th>
                )}
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  TVA
                </th>
                <th scope="col" className="py-2 pl-3 text-right font-medium">
                  Total HT
                </th>
              </tr>
            </thead>
            <tbody>
              {doc.items.map((item) => (
                <tr key={item.id} className="border-b align-top">
                  <td className="py-3 pr-4 whitespace-pre-line text-foreground">{item.description}</td>
                  <td className="type-amount px-3 py-3 text-right">{formatQuantity(item.quantity)}</td>
                  <td className="type-amount px-3 py-3 text-right whitespace-nowrap">{money(Number(item.unit_price))}</td>
                  {hasDiscount && (
                    <td className="type-amount px-3 py-3 text-right">
                      {Number(item.discount_rate) > 0 ? formatPercent(item.discount_rate) : "—"}
                    </td>
                  )}
                  <td className="type-amount px-3 py-3 text-right">{formatPercent(item.tax_rate)}</td>
                  <td className="type-amount py-3 pl-3 text-right whitespace-nowrap">{money(Number(item.line_total))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totaux */}
        <dl className="ml-auto grid w-full max-w-xs gap-1.5">
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Total HT</dt>
            <dd className="type-amount">{money(Number(doc.subtotal_ht))}</dd>
          </div>
          {totals.byRate.map((r) => (
            <div key={r.rate} className="flex justify-between gap-4">
              <dt className="text-muted-foreground">TVA {formatPercent(r.rate)}</dt>
              <dd className="type-amount">{money(r.tax)}</dd>
            </div>
          ))}
          <div className="mt-2 flex items-baseline justify-between gap-4 rounded-md bg-espresso px-3 py-2.5 text-creme">
            <dt className="font-semibold">Total TTC</dt>
            <dd className="type-amount text-lg font-semibold">{money(Number(doc.total_ttc))}</dd>
          </div>
        </dl>

        {doc.notes && (
          <section aria-label="Conditions" className="grid gap-1">
            <p className="type-eyebrow text-muted-foreground">Conditions et remarques</p>
            <p className="whitespace-pre-line text-foreground">{doc.notes}</p>
          </section>
        )}

        {/* Pied : règlement et mentions */}
        {(issuer?.bank_details || issuer?.mobile_money || issuer?.invoice_footer) && (
          <footer className="type-small grid gap-3 border-t pt-5 text-muted-foreground sm:grid-cols-2">
            {(issuer?.bank_details || issuer?.mobile_money) && (
              <div className="grid gap-0.5">
                <p className="font-semibold text-foreground">Règlement</p>
                {issuer?.bank_details && <p className="whitespace-pre-line">{issuer.bank_details}</p>}
                {issuer?.mobile_money && <p className="whitespace-pre-line">{issuer.mobile_money}</p>}
              </div>
            )}
            {issuer?.invoice_footer && <p className="whitespace-pre-line sm:text-right">{issuer.invoice_footer}</p>}
          </footer>
        )}
      </div>
    </article>
  );
}
