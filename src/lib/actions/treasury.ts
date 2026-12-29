"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requirePermission, requireUser } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";
import { dbErrorMessage } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/validation/auth";
import {
  attachReceiptSchema,
  categorySchema,
  createAccountSchema,
  expenseSchema,
  incomeSchema,
  rejectSchema,
  reversalSchema,
  transferSchema,
  updateAccountSchema,
  updateCategorySchema,
} from "@/lib/validation/treasury";

/**
 * Server Actions de la trésorerie (Phase 2).
 * Chaque action revérifie la session et la permission, valide avec Zod, puis laisse
 * la base appliquer ses règles (RLS + triggers) : soldes, machine à états, inaltérabilité.
 */

function values(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of formData.entries()) if (typeof value === "string") out[key] = value;
  return out;
}

function invalid(error: z.ZodError, formData: FormData): FormState {
  return { fieldErrors: z.flattenError(error).fieldErrors, values: values(formData) };
}

function revalidateTreasury() {
  revalidatePath("/", "layout");
}

// --- Comptes -----------------------------------------------------------------

export async function createAccount(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("settings.manage");
  const parsed = createAccountSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const supabase = await createClient();
  const { error } = await supabase.from("accounts").insert(parsed.data);
  if (error) return { message: dbErrorMessage(error), values: values(formData) };

  revalidateTreasury();
  return { ok: true, message: `Compte « ${parsed.data.name} » créé.` };
}

export async function updateAccount(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("settings.manage");
  const parsed = updateAccountSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const { id, ...changes } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("accounts").update(changes).eq("id", id);
  if (error) return { message: dbErrorMessage(error), values: values(formData) };

  revalidateTreasury();
  return { ok: true, message: "Compte mis à jour." };
}

export async function setAccountArchived(id: string, archived: boolean): Promise<FormState> {
  await requirePermission("settings.manage");
  if (!z.uuid().safeParse(id).success) return { message: "Compte introuvable." };
  const supabase = await createClient();
  const { error } = await supabase.from("accounts").update({ is_archived: archived }).eq("id", id);
  if (error) return { message: dbErrorMessage(error) };
  revalidateTreasury();
  return { ok: true };
}

// --- Catégories --------------------------------------------------------------

export async function createCategory(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("settings.manage");
  const parsed = categorySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const supabase = await createClient();
  const { error } = await supabase.from("categories").insert(parsed.data);
  if (error) return { message: dbErrorMessage(error), values: values(formData) };

  revalidateTreasury();
  return { ok: true, message: `Catégorie « ${parsed.data.name} » créée.` };
}

export async function updateCategory(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("settings.manage");
  const parsed = updateCategorySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const { id, ...changes } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("categories").update(changes).eq("id", id);
  if (error) return { message: dbErrorMessage(error), values: values(formData) };

  revalidateTreasury();
  return { ok: true, message: "Catégorie mise à jour." };
}

export async function setCategoryArchived(id: string, archived: boolean): Promise<FormState> {
  await requirePermission("settings.manage");
  if (!z.uuid().safeParse(id).success) return { message: "Catégorie introuvable." };
  const supabase = await createClient();
  const { error } = await supabase.from("categories").update({ is_archived: archived }).eq("id", id);
  if (error) return { message: dbErrorMessage(error) };
  revalidateTreasury();
  return { ok: true };
}

// --- Demandes de dépense -----------------------------------------------------

/** Crée (sans id) ou met à jour (avec id) un brouillon ; `intent=submit` le soumet à validation. */
export async function saveExpense(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requirePermission("expenses.submit");
  const parsed = expenseSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const { intent, ...fields } = parsed.data;
  if (fields.receipt_path && !fields.receipt_path.startsWith(`${user.id}/`)) {
    return { message: "La pièce justificative est invalide : déposez-la à nouveau.", values: values(formData) };
  }
  const status = intent === "submit" ? "pending_approval" : "draft";
  const id = formData.get("id");
  const supabase = await createClient();

  let savedId: string;
  if (typeof id === "string" && id) {
    if (!z.uuid().safeParse(id).success) return { message: "Demande introuvable." };
    const { data: previous } = await supabase.from("transactions").select("receipt_path").eq("id", id).maybeSingle();
    const { data, error } = await supabase
      .from("transactions")
      .update({ ...fields, status })
      .eq("id", id)
      .eq("status", "draft")
      .select("id");
    if (error) return { message: dbErrorMessage(error), values: values(formData) };
    if (!data?.length) return { message: "Cette demande n'est plus modifiable." };
    savedId = id;
    // Justificatif remplacé : supprimer l'ancien fichier.
    if (previous?.receipt_path && previous.receipt_path !== fields.receipt_path) {
      await supabase.storage.from("receipts").remove([previous.receipt_path]);
    }
  } else {
    const { data, error } = await supabase
      .from("transactions")
      .insert({ ...fields, type: "expense", status })
      .select("id")
      .single();
    if (error || !data) return { message: dbErrorMessage(error), values: values(formData) };
    savedId = data.id;
  }

  revalidateTreasury();
  redirect(`/depenses/${savedId}?${intent === "submit" ? "soumise" : "enregistree"}=1`);
}

export async function submitExpense(id: string): Promise<FormState> {
  await requirePermission("expenses.submit");
  if (!z.uuid().safeParse(id).success) return { message: "Demande introuvable." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("transactions")
    .update({ status: "pending_approval" })
    .eq("id", id)
    .eq("status", "draft")
    .select("id");
  if (error) return { message: dbErrorMessage(error) };
  if (!data?.length) return { message: "Cette demande n'est plus un brouillon." };
  revalidateTreasury();
  return { ok: true, message: "Demande soumise au Directeur financier." };
}

export async function deleteExpenseDraft(id: string): Promise<FormState> {
  await requirePermission("expenses.submit");
  if (!z.uuid().safeParse(id).success) return { message: "Demande introuvable." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("transactions")
    .delete()
    .eq("id", id)
    .eq("status", "draft")
    .select("receipt_path");
  if (error) return { message: dbErrorMessage(error) };
  if (!data?.length) return { message: "Seul un brouillon peut être supprimé." };
  const receipt = data[0]?.receipt_path;
  if (receipt) await supabase.storage.from("receipts").remove([receipt]);
  revalidateTreasury();
  redirect("/depenses?supprimee=1");
}

/** Joint le reçu d'une dépense validée qui n'en avait pas (seul le demandeur, une seule fois). */
export async function attachReceipt(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requirePermission("expenses.submit");
  const parsed = attachReceiptSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error, formData);
  if (!parsed.data.receipt_path.startsWith(`${user.id}/`)) {
    return { message: "La pièce justificative est invalide : déposez-la à nouveau." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("transactions")
    .update({ receipt_path: parsed.data.receipt_path })
    .eq("id", parsed.data.id)
    .eq("status", "approved")
    .is("receipt_path", null)
    .select("id");
  if (error) return { message: dbErrorMessage(error) };
  if (!data?.length) return { message: "Le justificatif de cette dépense a déjà été joint." };
  revalidateTreasury();
  redirect(`/depenses/${parsed.data.id}?justifiee=1`);
}

/** Supprime un justificatif déposé mais jamais rattaché (formulaire abandonné ou fichier remplacé). */
export async function discardReceipt(path: string): Promise<void> {
  const user = await requireUser();
  if (!path.startsWith(`${user.id}/`)) return;
  const supabase = await createClient();
  const { data } = await supabase.from("transactions").select("id").eq("receipt_path", path).limit(1);
  if (data?.length) return; // encore utilisé
  await supabase.storage.from("receipts").remove([path]);
}

// --- Validation (Directeur financier) ---------------------------------------

export async function approveExpense(id: string): Promise<FormState> {
  await requirePermission("expenses.approve");
  if (!z.uuid().safeParse(id).success) return { message: "Demande introuvable." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("transactions")
    .update({ status: "approved" })
    .eq("id", id)
    .eq("status", "pending_approval")
    .select("id");
  if (error) return { message: dbErrorMessage(error) };
  if (!data?.length) return { message: "Cette demande n'est plus en attente de validation." };
  revalidateTreasury();
  return { ok: true, message: "Dépense validée : le compte a été débité." };
}

export async function rejectExpense(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("expenses.approve");
  const parsed = rejectSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("transactions")
    .update({ status: "rejected", rejection_reason: parsed.data.rejection_reason })
    .eq("id", parsed.data.id)
    .eq("status", "pending_approval")
    .select("id");
  if (error) return { message: dbErrorMessage(error), values: values(formData) };
  if (!data?.length) return { message: "Cette demande n'est plus en attente de validation." };
  revalidateTreasury();
  return { ok: true, message: "Demande rejetée. Le demandeur verra le motif." };
}

// --- Entrées, virements, contre-passations (Directeur financier) ------------

export async function recordIncome(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("treasury.record");
  const parsed = incomeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("transactions")
    .insert({ ...parsed.data, type: "income" })
    .select("id")
    .single();
  if (error || !data) return { message: dbErrorMessage(error), values: values(formData) };
  revalidateTreasury();
  redirect(`/transactions/${data.id}?enregistree=1`);
}

export async function recordTransfer(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("treasury.record");
  const parsed = transferSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("transactions")
    .insert({ ...parsed.data, type: "transfer" })
    .select("id")
    .single();
  if (error || !data) return { message: dbErrorMessage(error), values: values(formData) };
  revalidateTreasury();
  redirect(`/transactions/${data.id}?enregistree=1`);
}

export async function reverseTransaction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requirePermission("treasury.record");
  const parsed = reversalSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const supabase = await createClient();
  const { data: original } = await supabase.from("transactions").select("*").eq("id", parsed.data.id).maybeSingle();
  if (!original) return { message: "Transaction introuvable." };
  if (!can(user.role, "treasury.record")) return { message: "Votre rôle ne permet pas cette opération." };

  const { data, error } = await supabase
    .from("transactions")
    .insert({
      type: original.type,
      account_id: original.account_id,
      target_account_id: original.target_account_id,
      category_id: original.category_id,
      amount: original.amount,
      reverses_id: original.id,
      notes: `Contre-passation : ${parsed.data.notes}`,
    })
    .select("id")
    .single();
  if (error || !data) return { message: dbErrorMessage(error), values: values(formData) };
  revalidateTreasury();
  redirect(`/transactions/${data.id}?contrepassee=1`);
}
