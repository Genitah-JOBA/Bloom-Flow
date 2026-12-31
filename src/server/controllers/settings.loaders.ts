import "server-only";
import { listAccounts } from "@/server/models/account.model";
import { listCategories } from "@/server/models/category.model";
import { requirePermission } from "@/server/services/session.service";

/** Loaders de la page « Comptes et catégories » (Directeur financier). */

export async function loadAccountSettings() {
  await requirePermission("settings.manage");
  return listAccounts({ includeArchived: true });
}

export async function loadCategorySettings() {
  await requirePermission("settings.manage");
  return listCategories({ includeArchived: true });
}
