"use server";

import { redirect } from "next/navigation";
import { removeReceipt } from "@/server/models/receipt.model";
import * as transactions from "@/server/models/transaction.model";
import { requirePermission, requireUser } from "@/server/services/session.service";
import type { FormState } from "@/shared/validation/auth";
import { attachReceiptSchema, expenseSchema } from "@/shared/validation/treasury";
import { failed, formInput, invalid, isUuid, refreshApp } from "./form";

/** Controller « demandes de dépense » (tout collaborateur autorisé à en soumettre). */

const BAD_RECEIPT = "La pièce justificative est invalide : déposez-la à nouveau.";

/** Crée (sans id) ou met à jour (avec id) un brouillon ; `intent=submit` le soumet à validation. */
export async function saveExpense(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requirePermission("expenses.submit");
  const parsed = expenseSchema.safeParse(formInput(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const { intent, ...fields } = parsed.data;
  // Un justificatif ne peut venir que du dossier de son auteur.
  if (fields.receipt_path && !fields.receipt_path.startsWith(`${user.id}/`)) return failed(BAD_RECEIPT, formData);
  const status = intent === "submit" ? "pending_approval" : "draft";
  const id = formData.get("id");

  let savedId: string;
  if (typeof id === "string" && id) {
    if (!isUuid(id)) return { message: "Demande introuvable." };
    const previousReceipt = await transactions.findReceiptPath(id);
    const result = await transactions.updateExpenseDraft(id, { ...fields, status });
    if (!result.ok) return failed(result.message, formData);
    savedId = id;
    // Justificatif remplacé : supprimer l'ancien fichier.
    if (previousReceipt && previousReceipt !== fields.receipt_path) await removeReceipt(previousReceipt);
  } else {
    const result = await transactions.insertTransaction({ ...fields, type: "expense", status });
    if (!result.ok) return failed(result.message, formData);
    savedId = result.data;
  }

  refreshApp();
  redirect(`/depenses/${savedId}?${intent === "submit" ? "soumise" : "enregistree"}=1`);
}

export async function submitExpense(id: string): Promise<FormState> {
  await requirePermission("expenses.submit");
  if (!isUuid(id)) return { message: "Demande introuvable." };
  const result = await transactions.submitExpenseDraft(id);
  if (!result.ok) return failed(result.message);
  refreshApp();
  return { ok: true, message: "Demande soumise au Directeur financier." };
}

export async function deleteExpenseDraft(id: string): Promise<FormState> {
  await requirePermission("expenses.submit");
  if (!isUuid(id)) return { message: "Demande introuvable." };
  const result = await transactions.deleteExpenseDraft(id);
  if (!result.ok) return failed(result.message);
  if (result.data) await removeReceipt(result.data);
  refreshApp();
  redirect("/depenses?supprimee=1");
}

/** Joint le reçu d'une dépense validée qui n'en avait pas (seul le demandeur, une seule fois). */
export async function attachReceipt(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requirePermission("expenses.submit");
  const parsed = attachReceiptSchema.safeParse(formInput(formData));
  if (!parsed.success) return invalid(parsed.error, formData);
  if (!parsed.data.receipt_path.startsWith(`${user.id}/`)) return { message: BAD_RECEIPT };

  const result = await transactions.attachReceiptTo(parsed.data.id, parsed.data.receipt_path);
  if (!result.ok) return failed(result.message);
  refreshApp();
  redirect(`/depenses/${parsed.data.id}?justifiee=1`);
}

/** Supprime un justificatif déposé mais jamais rattaché (formulaire abandonné ou fichier remplacé). */
export async function discardReceipt(path: string): Promise<void> {
  const user = await requireUser();
  if (!path.startsWith(`${user.id}/`)) return;
  if (await transactions.isReceiptInUse(path)) return;
  await removeReceipt(path);
}
