import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

const OTP_TYPES: EmailOtpType[] = ["invite", "recovery", "signup", "magiclink", "email_change", "email"];

/**
 * Point d'arrivée des liens envoyés par email (invitation, mot de passe oublié).
 * Modèles d'email Supabase à utiliser (voir README) :
 *   {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/mot-de-passe
 *   {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/mot-de-passe
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const nextParam = searchParams.get("next") ?? "/";
  // N'accepter qu'un chemin interne (évite les redirections ouvertes).
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/";

  // 1. Modèles d'email personnalisés : lien direct avec token_hash.
  if (tokenHash && type && OTP_TYPES.includes(type)) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) {
      return NextResponse.redirect(new URL(next, request.url));
    }
  }

  // 2. Modèles par défaut de Supabase (sans SMTP personnalisé) : Supabase vérifie le lien
  //    puis renvoie ici avec un code PKCE (ex. : « Mot de passe oublié » demandé depuis BloomFlow).
  const code = searchParams.get("code");
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(new URL(next, request.url));
    }
  }

  return NextResponse.redirect(new URL("/connexion?lien=invalide", request.url));
}
