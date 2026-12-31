import "server-only";
import type { EmailOtpType } from "@supabase/supabase-js";
import { verifyEmailLink } from "@/server/services/auth.service";

const OTP_TYPES: EmailOtpType[] = ["invite", "recovery", "signup", "magiclink", "email_change", "email"];

/**
 * Lien reçu par email (invitation, mot de passe oublié) : ouvre la session et renvoie
 * le chemin interne où rediriger, ou null si le lien est invalide ou expiré.
 */
export async function confirmEmailLink(params: URLSearchParams): Promise<string | null> {
  const nextParam = params.get("next") ?? "/";
  // N'accepter qu'un chemin interne (évite les redirections ouvertes).
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/";
  const type = params.get("type") as EmailOtpType | null;
  const ok = await verifyEmailLink({
    tokenHash: params.get("token_hash"),
    type: type && OTP_TYPES.includes(type) ? type : null,
    code: params.get("code"),
  });
  return ok ? next : null;
}
