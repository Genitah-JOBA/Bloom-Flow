import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured, SUPABASE_KEY, SUPABASE_URL } from "@/shared/config";
import type { Database } from "@/shared/types/database.types";

/** Routes accessibles sans être connecté. */
const PUBLIC_PATHS = ["/connexion", "/mot-de-passe-oublie", "/auth/"];

function isPublic(pathname: string) {
  return PUBLIC_PATHS.some((p) => (p.endsWith("/") ? pathname.startsWith(p) : pathname === p));
}

/**
 * Rafraîchit la session Supabase à chaque requête et redirige les visiteurs non connectés.
 * C'est une vérification « optimiste » : l'autorisation réelle est refaite au plus près
 * des données (DAL dans src/lib/auth/dal.ts, puis RLS dans la base).
 */
export async function updateSession(request: NextRequest) {
  // Sans configuration Supabase, l'application affiche la page d'installation.
  if (!isSupabaseConfigured()) {
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        for (const [key, value] of Object.entries(headers ?? {})) response.headers.set(key, value);
      },
    },
  });

  // Ne rien intercaler entre la création du client et getClaims() : c'est cet appel
  // qui valide le jeton et le renouvelle si besoin.
  const { data } = await supabase.auth.getClaims();
  const isSignedIn = Boolean(data?.claims?.sub);
  const { pathname } = request.nextUrl;

  const redirectTo = (path: string) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = "";
    const redirect = NextResponse.redirect(url);
    // Conserver les cookies de session éventuellement renouvelés.
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  };

  if (!isSignedIn && !isPublic(pathname)) {
    return redirectTo("/connexion");
  }
  if (isSignedIn && pathname === "/connexion") {
    return redirectTo("/");
  }

  return response;
}
