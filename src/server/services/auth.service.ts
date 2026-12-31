import "server-only";
import { io } from "next/cache";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/server/db/supabase";
import { createAdminClient, isAdminClientConfigured } from "@/server/db/supabase-admin";

/**
 * Service d'authentification (Supabase Auth). Seul point du back qui parle à `supabase.auth`.
 * Les messages d'erreur destinés à l'utilisateur sont choisis par les controllers.
 */

/** Identifiant de l'utilisateur de la session (jeton vérifié), ou null. */
export async function currentUserId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims?.sub ?? null;
}

export async function signInWithPassword(credentials: { email: string; password: string }) {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(credentials);
  return error;
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
}

export async function sendPasswordReset(email: string, redirectTo: string) {
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email, { redirectTo });
}

export async function changePassword(password: string) {
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  return error;
}

/** Lien d'email : modèle personnalisé (token_hash) ou modèle par défaut (code PKCE). */
export async function verifyEmailLink(link: { tokenHash?: string | null; type?: EmailOtpType | null; code?: string | null }): Promise<boolean> {
  const supabase = await createClient();
  if (link.tokenHash && link.type) {
    const { error } = await supabase.auth.verifyOtp({ type: link.type, token_hash: link.tokenHash });
    if (!error) return true;
  }
  if (link.code) {
    const { error } = await supabase.auth.exchangeCodeForSession(link.code);
    if (!error) return true;
  }
  return false;
}

/**
 * Invite un collaborateur par email (clé secrète requise). Le profil est créé par le
 * trigger handle_new_user ; le Directeur financier fixe ensuite son rôle et l'active.
 * Renvoie l'id du nouvel utilisateur, ou un message d'erreur.
 */
export async function inviteUser(email: string, fullName: string, redirectTo: string): Promise<{ id: string } | { error: string }> {
  if (!isAdminClientConfigured()) {
    return { error: "L'invitation par email demande la clé secrète Supabase (SUPABASE_SECRET_KEY) sur le serveur." };
  }
  const { data, error } = await createAdminClient().auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName },
    redirectTo,
  });
  if (error || !data.user) {
    if (error?.status === 422 || /already/i.test(error?.message ?? "")) return { error: "Un compte existe déjà avec cette adresse email." };
    if (error?.status === 429) return { error: "Trop d'emails envoyés. Utilisez plutôt « Créer un lien d'invitation », ou configurez un SMTP dans Supabase." };
    return { error: "L'email n'a pas pu être envoyé (configuration email de Supabase). Utilisez plutôt « Créer un lien d'invitation » et transmettez-le vous-même." };
  }
  return { id: data.user.id };
}

/**
 * Crée le compte et renvoie un lien d'invitation, sans envoyer d'email : le Directeur
 * financier le transmet lui-même (WhatsApp, Messenger…). Aucun SMTP n'est nécessaire.
 * Le lien passe par /auth/confirm, qui ouvre la session puis mène au choix du mot de passe.
 */
export async function createInviteLink(
  email: string,
  fullName: string,
  siteUrl: string,
): Promise<{ id: string; link: string } | { error: string }> {
  if (!isAdminClientConfigured()) {
    return { error: "L'invitation demande la clé secrète Supabase (SUPABASE_SECRET_KEY) sur le serveur." };
  }
  const { data, error } = await createAdminClient().auth.admin.generateLink({
    type: "invite",
    email,
    options: { data: { full_name: fullName }, redirectTo: `${siteUrl}/auth/confirm?next=/mot-de-passe` },
  });
  if (error || !data.user || !data.properties?.hashed_token) {
    if (error?.status === 422 || /already/i.test(error?.message ?? "")) return { error: "Un compte existe déjà avec cette adresse email." };
    return { error: "Le lien d'invitation n'a pas pu être créé. Réessayez dans un instant." };
  }
  const params = new URLSearchParams({ token_hash: data.properties.hashed_token, type: "invite", next: "/mot-de-passe" });
  return { id: data.user.id, link: `${siteUrl}/auth/confirm?${params}` };
}

/** Identifiants des comptes qui n'ont jamais ouvert de session (invitation en attente). */
export async function listNeverSignedIn(): Promise<Set<string>> {
  if (!isAdminClientConfigured()) return new Set();
  await io(); // lecture liée à la requête (voir server/db/supabase.ts)
  const { data, error } = await createAdminClient().auth.admin.listUsers({ perPage: 1000 });
  if (error) return new Set();
  return new Set(data.users.filter((u) => !u.last_sign_in_at).map((u) => u.id));
}

/**
 * Nouveau lien de connexion pour un compte qui ne s'est JAMAIS connecté. Refusé sinon :
 * le Directeur financier ne doit pas pouvoir ouvrir la session d'un collègue actif.
 */
export async function createAccessLink(userId: string, siteUrl: string): Promise<{ link: string } | { error: string }> {
  if (!isAdminClientConfigured()) return { error: "Cette action demande la clé secrète Supabase (SUPABASE_SECRET_KEY) sur le serveur." };
  const admin = createAdminClient();
  const { data: found, error: findError } = await admin.auth.admin.getUserById(userId);
  if (findError || !found.user?.email) return { error: "Utilisateur introuvable." };
  if (found.user.last_sign_in_at) {
    return { error: "Cette personne s'est déjà connectée : elle peut utiliser « Mot de passe oublié » sur l'écran de connexion." };
  }
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email: found.user.email });
  if (error || !data.properties?.hashed_token) return { error: "Le lien n'a pas pu être créé. Réessayez dans un instant." };
  const params = new URLSearchParams({ token_hash: data.properties.hashed_token, type: "magiclink", next: "/mot-de-passe" });
  return { link: `${siteUrl}/auth/confirm?${params}` };
}

export { isAdminClientConfigured };
