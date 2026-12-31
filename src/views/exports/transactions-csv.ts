import { EXPORT_COLUMNS, type ExportRow } from "./transaction-rows";

/**
 * CSV pour Excel en français : séparateur « ; », décimales avec virgule, dates JJ/MM/AAAA,
 * encodage UTF-8 avec BOM (sinon Excel affiche mal les accents).
 */

const frDate = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");

function cell(value: string | number | null, isDate: boolean): string {
  if (value === null) return "";
  const text = typeof value === "number" ? value.toFixed(2).replace(".", ",") : isDate ? frDate(value) : value;
  // Neutralise les formules (=, +, -, @) d'une cellule texte : protection contre l'injection CSV.
  const safe = typeof value === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function transactionsCsv(rows: ExportRow[]): string {
  const header = EXPORT_COLUMNS.map((c) => c.label).join(";");
  const lines = rows.map((r) =>
    EXPORT_COLUMNS.map((c) => cell(r[c.key], c.key === "date" || c.key === "approvedAt" || c.key === "sentOn")).join(";"),
  );
  return `\uFEFF${[header, ...lines].join("\r\n")}\r\n`;
}
