"use server";

import * as company from "@/server/models/company.model";
import { requirePermission } from "@/server/services/session.service";
import type { FormState } from "@/shared/validation/auth";
import { companySchema } from "@/shared/validation/invoicing";
import { failed, formInput, invalid, refreshApp } from "./form";

/** Controller « entreprise » : mentions légales reprises sur les devis et factures. */

export async function updateCompanyAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("invoices.manage");
  const parsed = companySchema.safeParse(formInput(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const result = await company.updateCompany(parsed.data);
  if (!result.ok) return failed(result.message, formData);
  refreshApp();
  return { ok: true, message: "Mentions légales enregistrées. Elles figurent sur les prochains PDF." };
}
