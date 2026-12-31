"use server";

import * as accounts from "@/server/models/account.model";
import * as categories from "@/server/models/category.model";
import { requirePermission } from "@/server/services/session.service";
import type { FormState } from "@/shared/validation/auth";
import {
  categorySchema,
  createAccountSchema,
  updateAccountSchema,
  updateCategorySchema,
} from "@/shared/validation/treasury";
import { failed, formInput, invalid, isUuid, refreshApp } from "./form";

/** Controller « comptes et catégories » (Directeur financier). */

export async function createAccount(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("settings.manage");
  const parsed = createAccountSchema.safeParse(formInput(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const result = await accounts.insertAccount(parsed.data);
  if (!result.ok) return failed(result.message, formData);
  refreshApp();
  return { ok: true, message: `Compte « ${parsed.data.name} » créé.` };
}

export async function updateAccount(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("settings.manage");
  const parsed = updateAccountSchema.safeParse(formInput(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const { id, ...changes } = parsed.data;
  const result = await accounts.updateAccount(id, changes);
  if (!result.ok) return failed(result.message, formData);
  refreshApp();
  return { ok: true, message: "Compte mis à jour." };
}

export async function setAccountArchived(id: string, archived: boolean): Promise<FormState> {
  await requirePermission("settings.manage");
  if (!isUuid(id)) return { message: "Compte introuvable." };
  const result = await accounts.updateAccount(id, { is_archived: archived });
  if (!result.ok) return failed(result.message);
  refreshApp();
  return { ok: true };
}

export async function createCategory(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("settings.manage");
  const parsed = categorySchema.safeParse(formInput(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const result = await categories.insertCategory(parsed.data);
  if (!result.ok) return failed(result.message, formData);
  refreshApp();
  return { ok: true, message: `Catégorie « ${parsed.data.name} » créée.` };
}

export async function updateCategory(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("settings.manage");
  const parsed = updateCategorySchema.safeParse(formInput(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const { id, ...changes } = parsed.data;
  const result = await categories.updateCategory(id, changes);
  if (!result.ok) return failed(result.message, formData);
  refreshApp();
  return { ok: true, message: "Catégorie mise à jour." };
}

export async function setCategoryArchived(id: string, archived: boolean): Promise<FormState> {
  await requirePermission("settings.manage");
  if (!isUuid(id)) return { message: "Catégorie introuvable." };
  const result = await categories.updateCategory(id, { is_archived: archived });
  if (!result.ok) return failed(result.message);
  refreshApp();
  return { ok: true };
}
