"use server";

import { redirect } from "next/navigation";
import { findAccountLabel } from "@/server/models/account.model";
import * as transactions from "@/server/models/transaction.model";
import { requirePermission } from "@/server/services/session.service";
import type { FormState } from "@/shared/validation/auth";
import { incomeSchema, paymentDetailsErrors, reversalSchema, transferSchema } from "@/shared/validation/treasury";
import { failed, formInput, formValues, invalid, refreshApp } from "./form";

/** Controller « mouvements de trésorerie » : entrées, virements, contre-passations (Directeur financier). */

export async function recordIncome(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("treasury.record");
  const parsed = incomeSchema.safeParse(formInput(formData));
  if (!parsed.success) return invalid(parsed.error, formData);
  // Paiement reçu sur un compte bancaire ou Mobile Money : détails de l'émetteur exigés.
  const account = await findAccountLabel(parsed.data.account_id);
  const missing = paymentDetailsErrors(account?.type, parsed.data, parsed.data.transaction_date);
  if (missing) return { fieldErrors: missing, values: formValues(formData) };

  const result = await transactions.insertTransaction({ ...parsed.data, type: "income" });
  if (!result.ok) return failed(result.message, formData);
  refreshApp();
  redirect(`/transactions/${result.data}?enregistree=1`);
}

export async function recordTransfer(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("treasury.record");
  const parsed = transferSchema.safeParse(formInput(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const result = await transactions.insertTransaction({ ...parsed.data, type: "transfer" });
  if (!result.ok) return failed(result.message, formData);
  refreshApp();
  redirect(`/transactions/${result.data}?enregistree=1`);
}

/** Corrige une transaction approuvée par une écriture inverse (elle-même inaltérable). */
export async function reverseTransaction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("treasury.record");
  const parsed = reversalSchema.safeParse(formInput(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const original = await transactions.findTransactionRow(parsed.data.id);
  if (!original) return { message: "Transaction introuvable." };

  const result = await transactions.insertTransaction({
    type: original.type,
    account_id: original.account_id,
    target_account_id: original.target_account_id,
    category_id: original.category_id,
    amount: original.amount,
    reverses_id: original.id,
    notes: `Contre-passation : ${parsed.data.notes}`,
  });
  if (!result.ok) return failed(result.message, formData);
  refreshApp();
  redirect(`/transactions/${result.data}?contrepassee=1`);
}
