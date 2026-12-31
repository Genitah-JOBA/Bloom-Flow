import "server-only";
import { listAccountLabels } from "@/server/models/account.model";
import { listCategories } from "@/server/models/category.model";
import { listProfiles } from "@/server/models/profile.model";
import { EXPORT_LIMIT, listTransactionsForExport } from "@/server/models/transaction.model";
import { requirePermission } from "@/server/services/session.service";
import { todayIso } from "@/shared/format";
import type { ExportFormat } from "@/shared/validation/admin";
import { journalFiltersSchema } from "@/shared/validation/treasury";

/**
 * Export comptable de la sélection filtrée du journal.
 * CSV et Excel : Directeur financier. PDF : Directeur financier et Investisseur.
 */
export async function loadTransactionExport(format: ExportFormat, raw: URLSearchParams) {
  const user = await requirePermission(format === "pdf" ? "transactions.exportPdf" : "transactions.exportSheets");
  const filters = journalFiltersSchema.parse(Object.fromEntries([...raw.entries()].filter(([, v]) => v !== "")));
  delete filters.page;

  const [{ rows, total }, accounts, categories, profiles] = await Promise.all([
    listTransactionsForExport(filters),
    listAccountLabels(),
    listCategories({ includeArchived: true }),
    listProfiles(),
  ]);

  // Description lisible des filtres, reprise en tête du PDF et du classeur.
  const criteria: string[] = [];
  if (filters.du || filters.au) criteria.push(`Période : ${filters.du ?? "…"} → ${filters.au ?? "…"}`);
  if (filters.compte) criteria.push(`Compte : ${accounts.find((a) => a.id === filters.compte)?.name ?? "—"}`);
  if (filters.categorie) criteria.push(`Catégorie : ${categories.find((c) => c.id === filters.categorie)?.name ?? "—"}`);
  if (filters.type) criteria.push(`Type : ${{ income: "Entrées", expense: "Dépenses", transfer: "Virements" }[filters.type]}`);
  if (filters.flux) criteria.push(`Flux : ${filters.flux === "interne" ? "Interne" : "Externe (clients)"}`);
  if (filters.statut) {
    criteria.push(
      `Statut : ${{ draft: "Brouillons", pending_approval: "En attente", approved: "Validées", rejected: "Rejetées" }[filters.statut]}`,
    );
  }
  if (filters.par) criteria.push(`Collaborateur : ${profiles.find((p) => p.id === filters.par)?.name ?? "—"}`);
  if (filters.q) criteria.push(`Recherche : « ${filters.q} »`);

  return {
    rows,
    total,
    truncated: total > rows.length,
    limit: EXPORT_LIMIT,
    criteria,
    generatedBy: user.fullName || user.email,
    generatedOn: todayIso(),
  };
}
