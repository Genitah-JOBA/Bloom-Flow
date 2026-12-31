import "server-only";
import writeXlsxFile, { type Row } from "write-excel-file/node";
import { EXPORT_COLUMNS, type ExportRow } from "./transaction-rows";

/**
 * Classeur Excel : une feuille « Journal » (en-tête figé, montants numériques au format
 * « # ##0,00 », dates réelles) précédée des critères de la sélection.
 */

const HEADER = { fontWeight: "bold" as const, backgroundColor: "#F4EBDD", color: "#1F130E" };

export async function transactionsXlsx(
  rows: ExportRow[],
  meta: { title: string; criteria: string[]; generated: string; truncated: string | null },
): Promise<Buffer> {
  const intro: Row[] = [
    [{ value: meta.title, fontWeight: "bold", fontSize: 14 }],
    [{ value: meta.generated }],
    ...meta.criteria.map((c) => [{ value: c }]),
    ...(meta.truncated ? [[{ value: meta.truncated, fontWeight: "bold" as const }] as Row] : []),
    [],
  ];
  const header: Row = EXPORT_COLUMNS.map((c) => ({ value: c.label, ...HEADER }));
  const body: Row[] = rows.map((r) =>
    EXPORT_COLUMNS.map((c) => {
      const v = r[c.key];
      if (c.money) return v === null ? null : { value: Number(v), type: Number, format: "#,##0.00" };
      if ((c.key === "date" || c.key === "approvedAt" || c.key === "sentOn") && v) {
        return { value: new Date(`${v}T00:00:00Z`), type: Date, format: "dd/mm/yyyy" };
      }
      return { value: String(v ?? "") };
    }),
  );

  return writeXlsxFile([...intro, header, ...body], {
    sheet: "Journal",
    columns: EXPORT_COLUMNS.map((c) => ({ width: c.width })),
    stickyRowsCount: intro.length + 1,
  }).toBuffer();
}
