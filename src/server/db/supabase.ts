import "server-only";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { SUPABASE_KEY, SUPABASE_URL } from "@/shared/config";
import type { Database } from "@/shared/types/database.types";

/**
 * Client Supabase côté serveur (Server Components, Server Actions, Route Handlers).
 * Il agit avec la session de l'utilisateur : toutes les requêtes passent par la RLS.
 */
export async function createClient() {
  const cookieStore = await cookies();
  // Supabase lit l'heure (Date.now) pour vérifier l'expiration du jeton : on signale à Next
  // que la suite dépend de la requête, sinon le pré-rendu (Cache Components) la refuse.
  // Sans effet en Server Action, Route Handler ou pendant une vraie requête.
  await io();

  return createServerClient<Database>(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Appelé depuis un Server Component : écriture impossible, sans conséquence,
          // car le proxy (src/proxy.ts) rafraîchit déjà la session à chaque requête.
        }
      },
    },
  });
}
