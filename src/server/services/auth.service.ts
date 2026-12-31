import "server-only";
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
    if (error?.status === 429) return { error: "Trop d'emails envoyés. Patientez avant de réessayer, ou configurez un SMTP dans Supabase." };
    return { error: "L'invitation n'a pas pu être envoyée. Vérifiez la configuration email de Supabase." };
  }
  return { id: data.user.id };
}

export { isAdminClientConfigured };
