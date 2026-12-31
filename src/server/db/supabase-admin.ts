import "server-only";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "@/shared/config";
import type { Database } from "@/shared/types/database.types";

/**
 * Client Supabase « administrateur » (clé secrète), utilisé uniquement pour inviter
 * un collaborateur par email. Il contourne la RLS : on ne s'en sert pour rien d'autre.
 *
 * La clé vient de SUPABASE_SECRET_KEY (jamais préfixée NEXT_PUBLIC_ : elle ne doit pas
 * atteindre le navigateur). Sans elle, l'invitation se fait depuis le tableau de bord Supabase.
 */
const SECRET_KEY = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

export function isAdminClientConfigured(): boolean {
  return SUPABASE_URL.startsWith("http") && SECRET_KEY.length > 0;
}

export function createAdminClient() {
  if (!isAdminClientConfigured()) throw new Error("SUPABASE_SECRET_KEY n'est pas configurée.");
  return createClient<Database>(SUPABASE_URL, SECRET_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
