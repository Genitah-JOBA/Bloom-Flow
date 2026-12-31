import "server-only";
import path from "node:path";
import { Document, Font, Page, Path, StyleSheet, Svg, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { CompanySettings, InvoiceDetail } from "@/lib/data/invoicing";
import { formatAmount, formatDate, formatPercent, formatQuantity } from "@/lib/format";
import { DOC_LABEL, fiscalLine } from "@/lib/invoicing/labels";
import { documentTotals } from "@/lib/invoicing/totals";

/**
 * PDF des devis et factures aux normes Oddity in Bloom (charte graphique) :
 * bandeau Espresso, titres Libre Baskerville, texte et montants Inter, filets Sable,
 * accent Cuivre ; aucun dégradé. Mentions légales (NIF, STAT, RCS) de l'émetteur et du client.
 * Les polices sont des .woff (react-pdf ne lit pas le woff2), copiées dans ./fonts (licence SIL OFL).
 */

const FONTS = path.join(process.cwd(), "src/lib/invoicing/fonts");
let registered = false;
function registerFonts() {
  if (registered) return;
  Font.register({
    family: "Inter",
    fonts: [
      { src: path.join(FONTS, "inter-latin-400-normal.woff"), fontWeight: 400 },
      { src: path.join(FONTS, "inter-latin-600-normal.woff"), fontWeight: 600 },
      { src: path.join(FONTS, "inter-latin-700-normal.woff"), fontWeight: 700 },
    ],
  });
  Font.register({ family: "Baskerville", src: path.join(FONTS, "libre-baskerville-latin-700-normal.woff"), fontWeight: 700 });
  Font.register({ family: "Pacifico", src: path.join(FONTS, "pacifico-latin-400-normal.woff") });
  // Pas de césure automatique : les désignations restent lisibles.
  Font.registerHyphenationCallback((word) => [word]);
  registered = true;
}

const C = {
  espresso: "#1F130E",
  chocolat: "#4A2C1D",
  cuivre: "#9A5F2E",
  caramel: "#D9A066",
  creme: "#F4EBDD",
  sable: "#E4D5C0",
  muted: "#6B5546",
  white: "#FFFFFF",
};

const s = StyleSheet.create({
  page: { fontFamily: "Inter", fontSize: 9, color: C.espresso, backgroundColor: C.white, paddingBottom: 70 },
  band: { height: 8, backgroundColor: C.espresso },
  body: { paddingHorizontal: 42, paddingTop: 28 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  legalName: { fontFamily: "Baskerville", fontWeight: 700, fontSize: 15, color: C.espresso },
  small: { fontSize: 8, color: C.muted, lineHeight: 1.45 },
  smallStrong: { fontSize: 8, color: C.espresso, fontWeight: 600 },
  title: { fontFamily: "Baskerville", fontWeight: 700, fontSize: 24, color: C.espresso, textAlign: "right" },
  number: { fontSize: 11, fontWeight: 600, color: C.cuivre, textAlign: "right", marginTop: 3 },
  meta: { marginTop: 8, flexDirection: "row", justifyContent: "flex-end", gap: 10 },
  metaLabel: { fontSize: 8, color: C.muted, textAlign: "right", lineHeight: 1.6 },
  metaValue: { fontSize: 8, color: C.espresso, textAlign: "right", lineHeight: 1.6 },
  clientBox: {
    marginTop: 22,
    marginLeft: "auto",
    width: 230,
    borderWidth: 1,
    borderColor: C.sable,
    borderRadius: 6,
    backgroundColor: C.creme,
    padding: 10,
  },
  eyebrow: { fontSize: 7, letterSpacing: 1.2, textTransform: "uppercase", color: C.muted },
  clientName: { fontSize: 11, fontWeight: 700, color: C.espresso, marginTop: 3, marginBottom: 2 },
  table: { marginTop: 22 },
  thead: { flexDirection: "row", borderBottomWidth: 1.5, borderBottomColor: C.espresso, paddingBottom: 5 },
  th: { fontSize: 7, letterSpacing: 0.8, textTransform: "uppercase", color: C.muted },
  row: { flexDirection: "row", borderBottomWidth: 0.75, borderBottomColor: C.sable, paddingVertical: 6 },
  cDesc: { flex: 1, paddingRight: 8 },
  cQty: { width: 42, textAlign: "right" },
  cPu: { width: 78, textAlign: "right" },
  cDisc: { width: 44, textAlign: "right" },
  cTax: { width: 40, textAlign: "right" },
  cTotal: { width: 84, textAlign: "right" },
  totals: { marginTop: 14, marginLeft: "auto", width: 230 },
  totalRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 2.5 },
  totalLabel: { color: C.muted },
  ttc: {
    marginTop: 6,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: C.espresso,
    color: C.creme,
    borderRadius: 4,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  ttcLabel: { fontWeight: 600, fontSize: 10, color: C.creme },
  ttcValue: { fontWeight: 700, fontSize: 12, color: C.creme },
  section: { marginTop: 20 },
  notes: { marginTop: 3, lineHeight: 1.5 },
  stamp: { marginTop: 16, fontSize: 9, fontWeight: 600, color: C.cuivre },
  signature: { marginTop: 24, flexDirection: "row", justifyContent: "flex-end" },
  signBox: { width: 200, height: 64, borderWidth: 1, borderColor: C.sable, borderRadius: 6, padding: 8 },
  footer: {
    position: "absolute",
    left: 42,
    right: 42,
    bottom: 22,
    borderTopWidth: 0.75,
    borderTopColor: C.sable,
    paddingTop: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 16,
  },
  footerCol: { flex: 1 },
  pageNo: { fontSize: 7, color: C.muted, textAlign: "right" },
  powered: { fontSize: 7, color: C.muted, textAlign: "right", marginTop: 2 },
  flow: { fontFamily: "Pacifico", fontSize: 7, color: C.cuivre },
});

/** Monogramme « OO » sur octogone Espresso (même géométrie que l'icône de l'application). */
function Mark({ size = 30 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Path d="M13 0H51L64 13V51L51 64H13L0 51V13Z" fill={C.espresso} />
      {/* translate(8.6 16.6) scale(1.25) appliqué aux tracés */}
      <Path
        d="M17.06 20.98L26.39 20.98L32.98 27.56L32.98 36.89L26.39 43.48L17.06 43.48L10.48 36.89L10.48 27.56Z"
        stroke={C.creme}
        strokeWidth={2.5}
        fill="none"
      />
      <Path
        d="M32.69 20.98L42.01 20.98L48.6 27.56L48.6 36.89L42.01 43.48L32.69 43.48L26.1 36.89L26.1 27.56Z"
        stroke={C.caramel}
        strokeWidth={2.5}
        fill="none"
      />
      <Path d="M32.98 32.23L32.98 36.89L26.39 43.48L17.06 43.48" stroke={C.creme} strokeWidth={2.5} fill="none" />
    </Svg>
  );
}

/** Montant pour le PDF : espaces fines insécables conservées, signe « − » typographique. */
function money(n: number | string, currency: InvoiceDetail["currency"]) {
  return formatAmount(n, { currency });
}

function InvoicePdf({ doc, company }: { doc: InvoiceDetail; company: CompanySettings | null }) {
  const label = DOC_LABEL[doc.type];
  const items = doc.items.map((i) => ({
    ...i,
    quantity: Number(i.quantity),
    unit_price: Number(i.unit_price),
    tax_rate: Number(i.tax_rate),
    discount_rate: Number(i.discount_rate),
  }));
  const totals = documentTotals(items);
  const hasDiscount = items.some((i) => i.discount_rate > 0);
  const issuerName = company?.legal_name || "Oddity in Bloom";
  const issuerFiscal = company ? fiscalLine(company) : null;
  const clientFiscal = fiscalLine(doc.client);
  const contact = [company?.phone, company?.email, company?.website].filter(Boolean).join(" · ");
  const clientContact = [doc.client.phone, doc.client.email].filter(Boolean).join(" · ");

  return (
    <Document
      title={`${label.one} ${doc.invoice_number ?? ""}`.trim()}
      author={issuerName}
      creator="BloomFlow"
      producer="BloomFlow"
      language="fr-FR"
    >
      <Page size="A4" style={s.page}>
        <View style={s.band} fixed />
        <View style={s.body}>
          <View style={s.header}>
            <View style={{ maxWidth: 260 }}>
              <View style={s.brandRow}>
                <Mark />
                <Text style={s.legalName}>{issuerName}</Text>
              </View>
              <View style={{ marginTop: 8 }}>
                {company?.address ? <Text style={s.small}>{company.address}</Text> : null}
                {contact ? <Text style={s.small}>{contact}</Text> : null}
                {issuerFiscal ? <Text style={s.small}>{issuerFiscal}</Text> : null}
              </View>
            </View>
            <View>
              <Text style={s.title}>{label.one}</Text>
              <Text style={s.number}>{doc.invoice_number ?? "BROUILLON"}</Text>
              <View style={s.meta}>
                <View>
                  <Text style={s.metaLabel}>Date</Text>
                  {doc.due_date ? <Text style={s.metaLabel}>{doc.type === "quote" ? "Valable jusqu'au" : "Échéance"}</Text> : null}
                  {doc.quote?.invoice_number ? <Text style={s.metaLabel}>Devis</Text> : null}
                  <Text style={s.metaLabel}>Devise</Text>
                </View>
                <View>
                  <Text style={s.metaValue}>{formatDate(doc.issue_date)}</Text>
                  {doc.due_date ? <Text style={s.metaValue}>{formatDate(doc.due_date)}</Text> : null}
                  {doc.quote?.invoice_number ? <Text style={s.metaValue}>{doc.quote.invoice_number}</Text> : null}
                  <Text style={s.metaValue}>{doc.currency}</Text>
                </View>
              </View>
            </View>
          </View>

          <View style={s.clientBox} wrap={false}>
            <Text style={s.eyebrow}>{doc.type === "quote" ? "Destinataire" : "Facturé à"}</Text>
            <Text style={s.clientName}>{doc.client.name}</Text>
            {doc.client.contact_name ? <Text style={s.small}>À l&apos;attention de {doc.client.contact_name}</Text> : null}
            {doc.client.address ? <Text style={s.small}>{doc.client.address}</Text> : null}
            {clientContact ? <Text style={s.small}>{clientContact}</Text> : null}
            {clientFiscal ? <Text style={s.small}>{clientFiscal}</Text> : null}
          </View>

          <View style={s.table}>
            <View style={s.thead} fixed>
              <Text style={[s.th, s.cDesc]}>Désignation</Text>
              <Text style={[s.th, s.cQty]}>Qté</Text>
              <Text style={[s.th, s.cPu]}>PU HT</Text>
              {hasDiscount ? <Text style={[s.th, s.cDisc]}>Remise</Text> : null}
              <Text style={[s.th, s.cTax]}>TVA</Text>
              <Text style={[s.th, s.cTotal]}>Total HT</Text>
            </View>
            {items.map((item) => (
              <View key={item.id} style={s.row} wrap={false}>
                <Text style={s.cDesc}>{item.description}</Text>
                <Text style={s.cQty}>{formatQuantity(item.quantity)}</Text>
                <Text style={s.cPu}>{money(item.unit_price, doc.currency)}</Text>
                {hasDiscount ? <Text style={s.cDisc}>{item.discount_rate > 0 ? formatPercent(item.discount_rate) : "—"}</Text> : null}
                <Text style={s.cTax}>{formatPercent(item.tax_rate)}</Text>
                <Text style={s.cTotal}>{money(item.line_total, doc.currency)}</Text>
              </View>
            ))}
          </View>

          <View style={s.totals} wrap={false}>
            <View style={s.totalRow}>
              <Text style={s.totalLabel}>Total HT</Text>
              <Text>{money(doc.subtotal_ht, doc.currency)}</Text>
            </View>
            {totals.byRate.map((r) => (
              <View key={r.rate} style={s.totalRow}>
                <Text style={s.totalLabel}>
                  TVA {formatPercent(r.rate)} sur {money(r.base, doc.currency)}
                </Text>
                <Text>{money(r.tax, doc.currency)}</Text>
              </View>
            ))}
            <View style={s.ttc}>
              <Text style={s.ttcLabel}>Total TTC</Text>
              <Text style={s.ttcValue}>{money(doc.total_ttc, doc.currency)}</Text>
            </View>
          </View>

          {doc.status === "paid" && doc.payment ? (
            <Text style={s.stamp}>Acquittée le {formatDate(doc.payment.transaction_date)}.</Text>
          ) : null}
          {doc.status === "cancelled" ? <Text style={s.stamp}>Document annulé.</Text> : null}

          {doc.notes ? (
            <View style={s.section} wrap={false}>
              <Text style={s.eyebrow}>Conditions et remarques</Text>
              <Text style={s.notes}>{doc.notes}</Text>
            </View>
          ) : null}

          {doc.type === "quote" ? (
            <View style={s.signature} wrap={false}>
              <View style={s.signBox}>
                <Text style={s.small}>Bon pour accord — date, nom et signature du client</Text>
              </View>
            </View>
          ) : null}
        </View>

        <View style={s.footer} fixed>
          <View style={s.footerCol}>
            {company?.bank_details || company?.mobile_money ? (
              <>
                <Text style={s.smallStrong}>Règlement</Text>
                {company?.bank_details ? <Text style={s.small}>{company.bank_details}</Text> : null}
                {company?.mobile_money ? <Text style={s.small}>{company.mobile_money}</Text> : null}
              </>
            ) : null}
          </View>
          <View style={s.footerCol}>
            {company?.invoice_footer ? <Text style={[s.small, { textAlign: "right" }]}>{company.invoice_footer}</Text> : null}
            <Text style={s.pageNo} render={({ pageNumber, totalPages }) => `${doc.invoice_number ?? "Brouillon"} · page ${pageNumber}/${totalPages}`} />
            <Text style={s.powered}>
              Édité avec Bloom<Text style={s.flow}>Flow</Text>
            </Text>
          </View>
        </View>
      </Page>
    </Document>
  );
}

export async function renderInvoicePdf(doc: InvoiceDetail, company: CompanySettings | null): Promise<Buffer> {
  registerFonts();
  return renderToBuffer(<InvoicePdf doc={doc} company={company} />);
}
