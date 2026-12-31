import "server-only";
import { findCompany } from "@/server/models/company.model";
import { requirePermission } from "@/server/services/session.service";

/** Loader de la page « Entreprise ». */
export async function loadCompany() {
  await requirePermission("invoices.manage");
  return findCompany();
}
