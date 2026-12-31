"use server";

import * as transactions from "@/server/models/transaction.model";
import { requirePermission } from "@/server/services/session.service";
import type { FormState } from "@/shared/validation/auth";
import { rejectSchema } from "@/shared/validation/treasury";
import { failed, formInput, invalid, isUuid, refreshApp } from "./form";

/** Controller « validation des dépenses » (Directeur financier). */

export async function approveExpense(id: string): Promise<FormState> {
  await requirePermission("expenses.approve");
  if (!isUuid(id)) return { message: "Demande introuvable." };
  const result = await transactions.approvePendingExpense(id);
  if (!result.ok) return failed(result.message);
  refreshApp();
  return { ok: true, message: "Dépense validée : le compte a été débité." };
}

export async function rejectExpense(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("expenses.approve");
  const parsed = rejectSchema.safeParse(formInput(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const result = await transactions.rejectPendingExpense(parsed.data.id, parsed.data.rejection_reason);
  if (!result.ok) return failed(result.message, formData);
  refreshApp();
  return { ok: true, message: "Demande rejetée. Le demandeur verra le motif." };
}
