/**
 * Formatage des montants selon la charte BloomFlow.
 * - Séparateur de milliers : espace fine insécable (fr-FR), virgule décimale.
 * - Devise après le montant : « 1 250 000,00 Ar », « 1 250,00 € », « 980,00 $ ».
 * - Sortie : vrai signe moins (U+2212) ; entrée : signe plus.
 */
export type Currency = "MGA" | "EUR" | "USD";
export type AmountSign = "in" | "out" | "none";

const SYMBOLS: Record<Currency, string> = { MGA: "Ar", EUR: "€", USD: "$" };
const NBSP = "\u00a0";
const MINUS = "\u2212";

export function formatAmount(
  value: number | string,
  {
    currency = "MGA",
    sign = "none",
    decimals = 2,
  }: { currency?: Currency; sign?: AmountSign; decimals?: 0 | 2 } = {},
): string {
  const n = Math.abs(typeof value === "string" ? Number(value) : value);
  const body = new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(n);
  const prefix = sign === "in" ? "+" : sign === "out" ? MINUS : "";
  return `${prefix}${body}${NBSP}${SYMBOLS[currency]}`;
}

/** Date au format JJ/MM/AAAA. */
export function formatDate(date: Date | string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(toDate(date));
}

/** Date et heure : JJ/MM/AAAA à HH:MM (heure de Madagascar). */
export function formatDateTime(date: Date | string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Indian/Antananarivo",
  }).format(toDate(date));
}

/** « 2026-12-20 » est une date calendaire : on la lit à midi pour éviter tout décalage de fuseau. */
function toDate(date: Date | string): Date {
  if (typeof date !== "string") return date;
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T12:00:00`) : new Date(date);
}

/** Date du jour à Madagascar, au format AAAA-MM-JJ (valeur par défaut des champs date). */
export function todayIso(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Indian/Antananarivo" }).format(new Date());
}

/** Quantité : jusqu'à 3 décimales, sans zéros inutiles (« 2 », « 1,5 »). */
export function formatQuantity(value: number | string): string {
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 }).format(Number(value));
}

/** Taux : « 20 % », « 5,5 % ». */
export function formatPercent(value: number | string): string {
  return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(Number(value))}\u00a0%`;
}
