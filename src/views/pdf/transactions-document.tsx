import "server-only";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { formatAmount, formatDate } from "@/shared/format";
import type { CurrencyCode } from "@/shared/types/database.types";
import type { ExportRow } from "@/views/exports/transaction-rows";
import { C, Mark, registerFonts } from "./theme";

/**
 * Export PDF du journal des opérations (Directeur financier, Investisseur) :
 * A4 paysage, en-tête de marque, critères de la sélection, tableau répété sur chaque page,
 * totaux des opérations validées par devise.
 */

// A4 paysage en dimensions explicites : avec orientation="landscape", react-pdf place
// les éléments ancrés par « bottom » d'après la hauteur portrait (hors de la feuille) : le pied de page est donc ancré par « top ».
const A4_LANDSCAPE: [number, number] = [841.89, 595.28];

const s = StyleSheet.create({
  page: { fontFamily: "Inter", fontSize: 7.5, color: C.espresso, backgroundColor: C.white, paddingTop: 26, paddingBottom: 44 },
  band: { position: "absolute", top: 0, left: 0, right: 0, height: 6, backgroundColor: C.espresso },
  body: { paddingHorizontal: 30 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { fontFamily: "Baskerville", fontWeight: 700, fontSize: 16 },
  small: { fontSize: 7.5, color: C.muted, lineHeight: 1.45 },
  criteria: { marginBottom: 10, padding: 8, backgroundColor: C.creme, borderRadius: 4 },
  thead: { flexDirection: "row", borderBottomWidth: 1.2, borderBottomColor: C.espresso, paddingBottom: 4 },
  th: { fontSize: 6.5, letterSpacing: 0.6, textTransform: "uppercase", color: C.muted },
  row: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: C.sable, paddingVertical: 4 },
  cDate: { width: 50 },
  cType: { width: 82 },
  cLabel: { flex: 1, paddingRight: 6 },
  cCat: { width: 90, paddingRight: 4 },
  cAcc: { width: 96, paddingRight: 4 },
  cAmt: { width: 76, textAlign: "right" },
  cStatus: { width: 56, paddingLeft: 8 },
  totals: { marginTop: 12, marginLeft: "auto", width: 330 },
  totalRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 2 },
  footer: {
    position: "absolute",
    left: 30,
    right: 30,
    top: A4_LANDSCAPE[1] - 38, // et non « bottom » : voir A4_LANDSCAPE
    borderTopWidth: 0.5,
    borderTopColor: C.sable,
    paddingTop: 6,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  footerCol: { flex: 1 },
  flow: { fontFamily: "Pacifico", color: C.cuivre },
});

// Une contre-passation figure en négatif (signe moins typographique).
const amt = (n: number | null, currency: string) =>
  n === null ? "" : formatAmount(n, { currency: currency as CurrencyCode, sign: n < 0 ? "out" : "none" });

export type TransactionsPdfMeta = {
  legalName: string;
  criteria: string[];
  generatedBy: string;
  generatedOn: string;
  truncated: string | null;
};

function TransactionsPdf({ rows, meta }: { rows: ExportRow[]; meta: TransactionsPdfMeta }) {
  // Totaux des opérations validées, par devise (virements exclus : ils ne changent pas la trésorerie globale).
  const totals = new Map<string, { income: number; expense: number }>();
  for (const r of rows) {
    if (r.status !== "Validée") continue;
    const t = totals.get(r.currency) ?? { income: 0, expense: 0 };
    t.income += r.income ?? 0;
    t.expense += r.expense ?? 0;
    totals.set(r.currency, t);
  }

  return (
    <Document title="Journal des opérations" author={meta.legalName} creator="BloomFlow" producer="BloomFlow" language="fr-FR">
      <Page size={A4_LANDSCAPE} style={s.page}>
        <View style={s.band} fixed />
        <View style={s.footer} fixed>
          <View style={s.footerCol}>
            <Text style={s.small}>Document interne — {meta.legalName}</Text>
          </View>
          <View style={s.footerCol}>
            <Text style={[s.small, { textAlign: "center" }]} render={({ pageNumber, totalPages }) => `Page ${pageNumber}/${totalPages}`} />
          </View>
          <View style={s.footerCol}>
            <Text style={[s.small, { textAlign: "right" }]}>
              Édité avec Bloom<Text style={s.flow}>Flow</Text>
            </Text>
          </View>
        </View>
        <View style={s.body}>
          <View style={s.header}>
            <View style={s.brandRow}>
              <Mark size={26} />
              <View>
                <Text style={s.title}>Journal des opérations</Text>
                <Text style={s.small}>{meta.legalName}</Text>
              </View>
            </View>
            <View>
              <Text style={[s.small, { textAlign: "right" }]}>
                Édité le {formatDate(meta.generatedOn)} par {meta.generatedBy}
              </Text>
              <Text style={[s.small, { textAlign: "right" }]}>
                {rows.length} opération{rows.length > 1 ? "s" : ""}
              </Text>
            </View>
          </View>

          <View style={s.criteria}>
            <Text style={[s.small, { color: C.espresso, fontWeight: 600 }]}>Sélection</Text>
            <Text style={s.small}>{meta.criteria.length ? meta.criteria.join("  ·  ") : "Toutes les opérations visibles"}</Text>
            {meta.truncated ? <Text style={[s.small, { color: C.espresso }]}>{meta.truncated}</Text> : null}
          </View>

          <View style={s.thead} fixed>
            <Text style={[s.th, s.cDate]}>Date</Text>
            <Text style={[s.th, s.cType]}>Type</Text>
            <Text style={[s.th, s.cLabel]}>Libellé</Text>
            <Text style={[s.th, s.cCat]}>Catégorie</Text>
            <Text style={[s.th, s.cAcc]}>Compte</Text>
            <Text style={[s.th, s.cAmt]}>Entrée</Text>
            <Text style={[s.th, s.cAmt]}>Sortie</Text>
            <Text style={[s.th, s.cAmt]}>Virement</Text>
            <Text style={[s.th, s.cStatus]}>Statut</Text>
          </View>
          {rows.map((r) => (
            <View key={r.reference} style={s.row} wrap={false}>
              <Text style={s.cDate}>{formatDate(r.date)}</Text>
              <Text style={s.cType}>{r.type}</Text>
              <Text style={s.cLabel}>{r.label || "—"}</Text>
              <Text style={s.cCat}>{r.category}</Text>
              <Text style={s.cAcc}>{r.target ? `${r.account} vers ${r.target}` : r.account}</Text>
              <Text style={s.cAmt}>{amt(r.income, r.currency)}</Text>
              <Text style={s.cAmt}>{amt(r.expense, r.currency)}</Text>
              <Text style={s.cAmt}>{amt(r.transfer, r.currency)}</Text>
              <Text style={s.cStatus}>{r.status}</Text>
            </View>
          ))}
          {rows.length === 0 ? <Text style={[s.small, { marginTop: 10 }]}>Aucune opération ne correspond à la sélection.</Text> : null}

          {totals.size > 0 ? (
            <View style={s.totals} wrap={false}>
              <Text style={[s.th, { marginBottom: 3 }]}>Totaux des opérations validées</Text>
              {[...totals].map(([currency, t]) => (
                <View key={currency}>
                  <View style={s.totalRow}>
                    <Text style={{ color: C.muted }}>Entrées ({currency})</Text>
                    <Text>{amt(t.income, currency)}</Text>
                  </View>
                  <View style={s.totalRow}>
                    <Text style={{ color: C.muted }}>Sorties ({currency})</Text>
                    <Text>{amt(t.expense, currency)}</Text>
                  </View>
                  <View style={[s.totalRow, { borderTopWidth: 0.5, borderTopColor: C.sable, marginBottom: 4 }]}>
                    <Text style={{ fontWeight: 600 }}>Solde ({currency})</Text>
                    <Text style={{ fontWeight: 600 }}>{formatAmount(t.income - t.expense, { currency: currency as CurrencyCode, sign: t.income - t.expense < 0 ? "out" : "none" })}</Text>
                  </View>
                </View>
              ))}
            </View>
          ) : null}
        </View>

      </Page>
    </Document>
  );
}

export async function renderTransactionsPdf(rows: ExportRow[], meta: TransactionsPdfMeta): Promise<Buffer> {
  registerFonts();
  return renderToBuffer(<TransactionsPdf rows={rows} meta={meta} />);
}
