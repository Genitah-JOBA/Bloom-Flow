"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/dal";
import { dbErrorMessage } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/validation/auth";
import {
  clientSchema,
  companySchema,
  docIdSchema,
  draftSchema,
  paymentSchema,
  updateClientSchema,
  type LineErrors,
} from "@/lib/validation/invoicing";

/**
 * Server Actions de la facturation (Phase 3). Réservées au Directeur financier
 * (permission invoices.manage, puis RLS). La base applique la numérotation, les
 * totaux, la machine à états et l'encaissement atomique (RPC).
 */

function values(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of formData.entries()) if (typeof value === "string") out[key] = value;
  return out;
}

function invalid(error: z.ZodError, formData: FormData): FormState {
  return { fieldErrors: z.flattenError(error).fieldErrors, values: values(formData) };
}

function revalidateAll() {
  revalidatePath("/", "layout");
}

// --- Clients ------------------------------------------------------------------

export async function createClientAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("invoices.manage");
  const parsed = clientSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const supabase = await createClient();
  const { data, error } = await supabase.from("clients").insert(parsed.data).select("id").single();
  if (error) return { message: dbErrorMessage(error), values: values(formData) };
  revalidateAll();
  const next = formData.get("next");
  if (next === "devis" || next === "facture") {
    redirect(`/factures/nouveau?type=${next === "devis" ? "quote" : "invoice"}&client=${data.id}`);
  }
  redirect(`/clients/${data.id}?cree=1`);
}

export async function updateClientAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("invoices.manage");
  const parsed = updateClientSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const { id, ...fields } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("clients").update(fields).eq("id", id);
  if (error) return { message: dbErrorMessage(error), values: values(formData) };
  revalidateAll();
  return { ok: true, message: "Fiche client enregistrée." };
}

export async function deleteClientAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("invoices.manage");
  const parsed = z.object({ id: z.uuid() }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { message: "Client introuvable." };

  const supabase = await createClient();
  const { error } = await supabase.from("clients").delete().eq("id", parsed.data.id);
  if (error) return { message: dbErrorMessage(error) };
  revalidateAll();
  redirect("/clients?supprime=1");
}

// --- Brouillons -----------------------------------------------------------------

export type DraftState = FormState & { lineErrors?: Record<number, LineErrors> };

/** Enregistre un brouillon (en-tête + lignes, atomique) ; « issue » l'émet ensuite. */
export async function saveDraftAction(_prev: DraftState, formData: FormData): Promise<DraftState> {
  await requirePermission("invoices.manage");
  const parsed = draftSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const lineErrors: Record<number, LineErrors> = {};
    for (const issue of parsed.error.issues) {
      const [root, index, field] = issue.path;
      if (root === "items" && typeof index === "number" && typeof field === "string") {
        (lineErrors[index] ??= {})[field as keyof LineErrors] ??= issue.message;
      }
    }
    return {
      ...invalid(parsed.error, formData),
      lineErrors,
      message: Object.keys(lineErrors).length ? "Certaines lignes sont incomplètes : corrigez les champs signalés." : undefined,
    };
  }

  const { id, type, client_id, currency, issue_date, delay_days, notes, items, intent } = parsed.data;
  const due = delay_days === null ? null : addDays(issue_date, delay_days);
  const supabase = await createClient();
  const { data: savedId, error } = await supabase.rpc("save_invoice_draft", {
    p_id: id ?? null,
    p_doc: { type, client_id, currency, issue_date, due_date: due, notes },
    p_items: items,
  });
  if (error || !savedId) return { message: dbErrorMessage(error), values: values(formData) };

  if (intent === "issue") {
    const { error: issueError } = await supabase.from("invoices").update({ status: "sent" }).eq("id", savedId);
    revalidateAll();
    if (issueError) redirect(`/factures/${savedId}/modifier?erreur=${encodeURIComponent(dbErrorMessage(issueError))}`);
    redirect(`/factures/${savedId}?emis=1`);
  }
  revalidateAll();
  redirect(`/factures/${savedId}?enregistre=1`);
}

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export async function deleteDraftAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("invoices.manage");
  const parsed = docIdSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { message: "Document introuvable." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("invoices").delete().eq("id", parsed.data.id).eq("status", "draft").select("type");
  if (error) return { message: dbErrorMessage(error) };
  if (!data?.length) return { message: "Seul un brouillon peut être supprimé." };
  revalidateAll();
  redirect(`/factures?type=${data[0]!.type}&supprime=1`);
}

// --- Cycle de vie ---------------------------------------------------------------

type Transition = "issue" | "accept" | "decline" | "cancel";

const TRANSITIONS: Record<Transition, { to: "sent" | "accepted" | "declined" | "cancelled"; flash: string }> = {
  issue: { to: "sent", flash: "emis" },
  accept: { to: "accepted", flash: "accepte" },
  decline: { to: "declined", flash: "refuse" },
  cancel: { to: "cancelled", flash: "annule" },
};

/** Change le statut d'un document (la base vérifie que la transition est permise). */
export async function transitionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("invoices.manage");
  const parsed = docIdSchema
    .extend({ transition: z.enum(["issue", "accept", "decline", "cancel"]) })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { message: "Action inconnue." };

  const { id, transition } = parsed.data;
  const { to, flash } = TRANSITIONS[transition];
  const supabase = await createClient();
  const { error } = await supabase.from("invoices").update({ status: to }).eq("id", id);
  if (error) return { message: dbErrorMessage(error) };
  revalidateAll();
  redirect(`/factures/${id}?${flash}=1`);
}

/** Devis accepté → facture brouillon, en un clic. */
export async function convertQuoteAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("invoices.manage");
  const parsed = docIdSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { message: "Devis introuvable." };

  const supabase = await createClient();
  const { data: invoiceId, error } = await supabase.rpc("convert_quote_to_invoice", { p_quote_id: parsed.data.id });
  if (error || !invoiceId) return { message: dbErrorMessage(error) };
  revalidateAll();
  redirect(`/factures/${invoiceId}?converti=1`);
}

/** « Enregistrer le paiement » : entrée validée + facture payée (RPC atomique). */
export async function recordPaymentAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("invoices.manage");
  const parsed = paymentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const supabase = await createClient();
  const { error } = await supabase.rpc("record_invoice_payment", {
    p_invoice_id: parsed.data.id,
    p_account_id: parsed.data.account_id,
    p_payment_date: parsed.data.payment_date,
    p_category_id: parsed.data.category_id,
  });
  if (error) return { message: dbErrorMessage(error), values: values(formData) };
  revalidateAll();
  redirect(`/factures/${parsed.data.id}?paye=1`);
}

// --- Entreprise -------------------------------------------------------------------

export async function updateCompanyAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("invoices.manage");
  const parsed = companySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const supabase = await createClient();
  const { data, error } = await supabase.from("company_settings").update(parsed.data).eq("singleton", true).select("id");
  if (error) return { message: dbErrorMessage(error), values: values(formData) };
  if (!data?.length) return { message: "La fiche de l'entreprise est introuvable : exécutez la migration de la phase 3." };
  revalidateAll();
  return { ok: true, message: "Mentions légales enregistrées. Elles figurent sur les prochains PDF." };
}

