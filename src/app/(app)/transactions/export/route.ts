import { type NextRequest } from "next/server";
import { loadTransactionExport } from "@/server/controllers/export.loaders";
import { formatDate } from "@/shared/format";
import { EXPORT_FORMATS, type ExportFormat } from "@/shared/validation/admin";
import { exportFileName, toExportRow } from "@/views/exports/transaction-rows";
import { transactionsCsv } from "@/views/exports/transactions-csv";
import { transactionsXlsx } from "@/views/exports/transactions-xlsx";
import { renderTransactionsPdf } from "@/views/pdf/transactions-document";

/**
 * Exports comptables de la sélection filtrée du journal :
 * /transactions/export?format=csv|xlsx|pdf&<mêmes filtres que le journal>.
 */
export async function GET(request: NextRequest) {
  const params = new URLSearchParams(request.nextUrl.searchParams);
  const format = params.get("format") as ExportFormat | null;
  if (!format || !EXPORT_FORMATS.includes(format)) return new Response("Format d'export inconnu.", { status: 400 });
  params.delete("format");

  const data = await loadTransactionExport(format, params);
  const rows = data.rows.map(toExportRow);
  const truncated = data.truncated
    ? `Export limité aux ${data.limit} opérations les plus récentes sur ${data.total} : affinez les filtres pour obtenir le reste.`
    : null;
  const generated = `Édité le ${formatDate(data.generatedOn)} par ${data.generatedBy}`;

  const headers = (type: string, ext: string) => ({
    "Content-Type": type,
    "Content-Disposition": `attachment; filename="${exportFileName(data.generatedOn, ext)}"`,
    "Cache-Control": "private, no-store",
  });

  if (format === "csv") {
    return new Response(transactionsCsv(rows), { headers: headers("text/csv; charset=utf-8", "csv") });
  }
  if (format === "xlsx") {
    const buffer = await transactionsXlsx(rows, { title: "Journal des opérations — Oddity in Bloom", criteria: data.criteria, generated, truncated });
    return new Response(new Uint8Array(buffer), {
      headers: headers("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "xlsx"),
    });
  }
  const pdf = await renderTransactionsPdf(rows, {
    legalName: "Oddity in Bloom",
    criteria: data.criteria,
    generatedBy: data.generatedBy,
    generatedOn: data.generatedOn,
    truncated,
  });
  return new Response(new Uint8Array(pdf), { headers: headers("application/pdf", "pdf") });
}
