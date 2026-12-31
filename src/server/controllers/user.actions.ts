"use server";

import { headers } from "next/headers";
import { updateProfile } from "@/server/models/profile.model";
import { createAccessLink, createInviteLink, inviteUser } from "@/server/services/auth.service";
import { requirePermission } from "@/server/services/session.service";
import type { FormState } from "@/shared/validation/auth";
import { inviteUserSchema, setActiveSchema, updateUserSchema } from "@/shared/validation/admin";
import { failed, formInput, invalid, isUuid, refreshApp } from "./form";

/** Controller « utilisateurs et rôles » (Directeur financier). */

export async function updateUserAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requirePermission("users.manage");
  const parsed = updateUserSchema.safeParse(formInput(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const { id, ...changes } = parsed.data;
  // Garde-fou (aussi vérifié par la base) : on ne se retire pas ses propres droits.
  if (id === me.id && changes.role !== me.role) {
    return failed("Vous ne pouvez pas modifier votre propre rôle.", formData);
  }
  const result = await updateProfile(id, changes);
  if (!result.ok) return failed(result.message, formData);
  refreshApp();
  return { ok: true, message: "Utilisateur enregistré." };
}

/** Active ou désactive un compte. Un compte désactivé ne peut plus se connecter ; son historique reste. */
export async function setUserActiveAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requirePermission("users.manage");
  const parsed = setActiveSchema.safeParse(formInput(formData));
  if (!parsed.success) return { message: "Demande invalide." };
  const { id, active } = parsed.data;
  if (id === me.id) return { message: "Vous ne pouvez pas désactiver votre propre compte." };
  const result = await updateProfile(id, { is_active: active });
  if (!result.ok) return { message: result.message };
  refreshApp();
  return { ok: true, message: active ? "Compte activé : la personne peut se connecter." : "Compte désactivé : la personne ne peut plus se connecter." };
}

async function siteUrl(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** État du formulaire d'invitation : en mode « lien », le lien à transmettre. */
export type InviteState = FormState & { link?: string; email?: string };

/**
 * Invite un collaborateur, puis lui attribue son rôle et active son compte.
 * mode=email : Supabase envoie l'email (SMTP requis au-delà des membres du projet).
 * mode=link  : aucun email, le Directeur financier transmet le lien lui-même.
 */
export async function inviteUserAction(_prev: InviteState, formData: FormData): Promise<InviteState> {
  await requirePermission("users.manage");
  const parsed = inviteUserSchema.safeParse(formInput(formData));
  if (!parsed.success) return invalid(parsed.error, formData);

  const { email, full_name, role } = parsed.data;
  const site = await siteUrl();
  const byLink = formData.get("mode") === "link";
  const invited = byLink
    ? await createInviteLink(email, full_name, site)
    : await inviteUser(email, full_name, `${site}/auth/confirm?next=/mot-de-passe`);
  if ("error" in invited) return failed(invited.error, formData);

  const result = await updateProfile(invited.id, { full_name, role, is_active: true });
  refreshApp();
  const link: string | undefined = "link" in invited ? (invited.link as string) : undefined;
  if (!result.ok) {
    return { link, email, message: `Compte créé, mais le rôle n'a pas pu être enregistré : ${result.message} Modifiez-le dans la liste.` };
  }
  return byLink
    ? { ok: true, link, email, message: `Compte créé pour ${email}. Transmettez-lui ce lien : il y choisira son mot de passe.` }
    : { ok: true, email, message: `Invitation envoyée à ${email}. Le lien lui permet de choisir son mot de passe.` };
}

/** Nouveau lien pour un collaborateur qui ne s'est jamais connecté (lien expiré ou perdu). */
export async function newAccessLinkAction(_prev: InviteState, formData: FormData): Promise<InviteState> {
  await requirePermission("users.manage");
  const id = String(formData.get("id") ?? "");
  if (!isUuid(id)) return { message: "Utilisateur introuvable." };
  const created = await createAccessLink(id, await siteUrl());
  if ("error" in created) return { message: created.error };
  return { ok: true, link: created.link, message: "Nouveau lien créé. L'ancien ne fonctionne plus." };
}
