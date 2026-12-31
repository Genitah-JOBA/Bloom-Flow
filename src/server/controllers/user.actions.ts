"use server";

import { headers } from "next/headers";
import { updateProfile } from "@/server/models/profile.model";
import { inviteUser } from "@/server/services/auth.service";
import { requirePermission } from "@/server/services/session.service";
import type { FormState } from "@/shared/validation/auth";
import { inviteUserSchema, updateUserSchema } from "@/shared/validation/admin";
import { failed, formInput, invalid, refreshApp } from "./form";

/** Controller « utilisateurs et rôles » (Directeur financier). */

export async function updateUserAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requirePermission("users.manage");
  const parsed = updateUserSchema.safeParse(formInput(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const { id, ...changes } = parsed.data;
  // Garde-fou (aussi vérifié par la base) : on ne se retire pas ses propres droits.
  if (id === me.id && (changes.role !== me.role || !changes.is_active)) {
    return failed("Vous ne pouvez pas modifier votre propre rôle ni désactiver votre propre compte.", formData);
  }
  const result = await updateProfile(id, changes);
  if (!result.ok) return failed(result.message, formData);
  refreshApp();
  return { ok: true, message: changes.is_active ? "Utilisateur enregistré." : "Utilisateur enregistré : son compte est désactivé." };
}

async function siteUrl(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Invite un collaborateur par email, puis lui attribue son rôle et active son compte. */
export async function inviteUserAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("users.manage");
  const parsed = inviteUserSchema.safeParse(formInput(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const { email, full_name, role } = parsed.data;
  const invited = await inviteUser(email, full_name, `${await siteUrl()}/auth/confirm?next=/mot-de-passe`);
  if ("error" in invited) return failed(invited.error, formData);

  const result = await updateProfile(invited.id, { full_name, role, is_active: true });
  refreshApp();
  if (!result.ok) {
    return { message: `Invitation envoyée, mais le rôle n'a pas pu être enregistré : ${result.message} Modifiez-le dans la liste.` };
  }
  return { ok: true, message: `Invitation envoyée à ${email}. Le lien lui permet de choisir son mot de passe.` };
}
