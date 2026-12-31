import { NextResponse, type NextRequest } from "next/server";
import { confirmEmailLink } from "@/server/controllers/auth.loaders";

/**
 * Point d'arrivée des liens envoyés par email (invitation, mot de passe oublié) :
 * modèles personnalisés (token_hash) ou modèles par défaut de Supabase (code PKCE).
 */
export async function GET(request: NextRequest) {
  const next = await confirmEmailLink(request.nextUrl.searchParams);
  return NextResponse.redirect(new URL(next ?? "/connexion?lien=invalide", request.url));
}
