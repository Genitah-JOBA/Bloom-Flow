"use server";

import { redirect } from "next/navigation";
import * as clients from "@/server/models/client.model";
import { requirePermission } from "@/server/services/session.service";
import type { FormState } from "@/shared/validation/auth";
import { clientSchema, updateClientSchema } from "@/shared/validation/invoicing";
import { failed, formInput, invalid, isUuid, refreshApp } from "./form";

/** Controller « clients » (Directeur financier). */

export async function createClientAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("invoices.manage");
  const parsed = clientSchema.safeParse(formInput(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const result = await clients.insertClient(parsed.data);
  if (!result.ok) return failed(result.message, formData);
  refreshApp();
  // Création depuis « Nouveau devis / Nouvelle facture » : on y revient avec le client choisi.
  const next = formData.get("next");
  if (next === "devis" || next === "facture") {
    redirect(`/factures/nouveau?type=${next === "devis" ? "quote" : "invoice"}&client=${result.data}`);
  }
  redirect(`/clients/${result.data}?cree=1`);
}

export async function updateClientAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("invoices.manage");
  const parsed = updateClientSchema.safeParse(formInput(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const { id, ...fields } = parsed.data;
  const result = await clients.updateClient(id, fields);
  if (!result.ok) return failed(result.message, formData);
  refreshApp();
  return { ok: true, message: "Fiche client enregistrée." };
}

export async function deleteClientAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("invoices.manage");
  const id = formData.get("id");
  if (!isUuid(id)) return { message: "Client introuvable." };

  const result = await clients.deleteClient(id);
  if (!result.ok) return failed(result.message);
  refreshApp();
  redirect("/clients?supprime=1");
}
