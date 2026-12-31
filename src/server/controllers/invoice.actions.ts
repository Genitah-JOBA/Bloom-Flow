"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import * as invoices from "@/server/models/invoice.model";
import { requirePermission } from "@/server/services/session.service";
import type { FormState } from "@/shared/validation/auth";
import { docIdSchema, draftSchema, paymentSchema, type LineErrors } from "@/shared/validation/invoicing";
import { paymentDetailsErrors } from "@/shared/validation/treasury";
import { findAccountLabel } from "@/server/models/account.model";
import { failed, formInput, invalid, refreshApp, formValues } from "./form";

/** Controller « devis et factures » (Directeur financier). */

export type DraftState = FormState & { lineErrors?: Record<number, LineErrors> };

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Enregistre un brouillon (en-tête + lignes, atomique) ; « issue » l'émet ensuite. */
export async function saveDraftAction(_prev: DraftState, formData: FormData): Promise<DraftState> {
  await requirePermission("invoices.manage");
  const parsed = draftSchema.safeParse(formInput(formData));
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
  const saved = await invoices.saveDraft({
    id,
    doc: { type, client_id, currency, issue_date, due_date: delay_days === null ? null : addDays(issue_date, delay_days), notes: notes ?? null },
    items,
  });
  if (!saved.ok) return failed(saved.message, formData);

  if (intent === "issue") {
    const issued = await invoices.setInvoiceStatus(saved.data, "sent");
    refreshApp();
    if (!issued.ok) redirect(`/factures/${saved.data}/modifier?erreur=${encodeURIComponent(issued.message)}`);
    redirect(`/factures/${saved.data}?emis=1`);
  }
  refreshApp();
  redirect(`/factures/${saved.data}?enregistre=1`);
}

export async function deleteDraftAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("invoices.manage");
  const parsed = docIdSchema.safeParse(formInput(formData));
  if (!parsed.success) return { message: "Document introuvable." };

  const result = await invoices.deleteDraft(parsed.data.id);
  if (!result.ok) return failed(result.message);
  refreshApp();
  redirect(`/factures?type=${result.data}&supprime=1`);
}

const TRANSITIONS = {
  issue: { to: "sent", flash: "emis" },
  accept: { to: "accepted", flash: "accepte" },
  decline: { to: "declined", flash: "refuse" },
  cancel: { to: "cancelled", flash: "annule" },
} as const;

/** Change le statut d'un document (la base vérifie que la transition est permise). */
export async function transitionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("invoices.manage");
  const parsed = docIdSchema
    .extend({ transition: z.enum(["issue", "accept", "decline", "cancel"]) })
    .safeParse(formInput(formData));
  if (!parsed.success) return { message: "Action inconnue." };

  const { id, transition } = parsed.data;
  const { to, flash } = TRANSITIONS[transition];
  const result = await invoices.setInvoiceStatus(id, to);
  if (!result.ok) return failed(result.message);
  refreshApp();
  redirect(`/factures/${id}?${flash}=1`);
}

/** Devis accepté → facture brouillon, en un clic. */
export async function convertQuoteAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("invoices.manage");
  const parsed = docIdSchema.safeParse(formInput(formData));
  if (!parsed.success) return { message: "Devis introuvable." };

  const result = await invoices.convertQuote(parsed.data.id);
  if (!result.ok) return failed(result.message);
  refreshApp();
  redirect(`/factures/${result.data}?converti=1`);
}

/** « Encaisser » : entrée validée + facture payée (RPC atomique). */
export async function recordPaymentAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("invoices.manage");
  const parsed = paymentSchema.safeParse(formInput(formData));
  if (!parsed.success) return invalid(parsed.error, formData);
  const account = await findAccountLabel(parsed.data.account_id);
  const missing = paymentDetailsErrors(account?.type, parsed.data, parsed.data.payment_date);
  if (missing) return { fieldErrors: missing, values: formValues(formData) };

  const result = await invoices.recordPayment({
    invoiceId: parsed.data.id,
    accountId: parsed.data.account_id,
    paymentDate: parsed.data.payment_date,
    categoryId: parsed.data.category_id,
    payer: {
      name: parsed.data.payer_name ?? null,
      phone: parsed.data.payer_phone ?? null,
      bank: parsed.data.payer_bank ?? null,
      account: parsed.data.payer_account ?? null,
      sentOn: parsed.data.sent_on ?? null,
    },
  });
  if (!result.ok) return failed(result.message, formData);
  refreshApp();
  redirect(`/factures/${parsed.data.id}?paye=1`);
}
