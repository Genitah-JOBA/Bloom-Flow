/**
 * Calcul des totaux d'un devis ou d'une facture, identique à celui de la base
 * (colonne générée invoice_items.line_total et trigger recompute_invoice_totals) :
 *   ligne HT = arrondi(quantité × PU HT × (1 − remise %), 2)
 *   TVA      = Σ arrondi(ligne HT × taux %, 2)
 *   TTC      = HT + TVA
 * L'arrondi est « au plus proche, moitié vers le haut », comme round() de PostgreSQL.
 * La base reste la source de vérité ; ce calcul sert à l'aperçu en direct dans l'éditeur.
 */

export type LineInput = {
  quantity: number;
  unit_price: number;
  tax_rate: number;
  discount_rate: number;
};

/** Arrondi à 2 décimales sans erreur de flottant (valeurs positives). */
export function round2(n: number): number {
  return Number(Math.round(Number(`${n}e2`)) + "e-2");
}

export function lineTotal(line: LineInput): number {
  return round2(line.quantity * line.unit_price * (1 - line.discount_rate / 100));
}

export function documentTotals(lines: LineInput[]) {
  let subtotal = 0;
  let tax = 0;
  const byRate = new Map<number, { base: number; tax: number }>();
  for (const line of lines) {
    const ht = lineTotal(line);
    const t = round2((ht * line.tax_rate) / 100);
    subtotal += ht;
    tax += t;
    const entry = byRate.get(line.tax_rate) ?? { base: 0, tax: 0 };
    entry.base = round2(entry.base + ht);
    entry.tax = round2(entry.tax + t);
    byRate.set(line.tax_rate, entry);
  }
  subtotal = round2(subtotal);
  tax = round2(tax);
  return {
    subtotal,
    tax,
    total: round2(subtotal + tax),
    /** Ventilation de la TVA par taux (mention utile sur la facture). */
    byRate: [...byRate.entries()].sort(([a], [b]) => b - a).map(([rate, v]) => ({ rate, ...v })),
  };
}
