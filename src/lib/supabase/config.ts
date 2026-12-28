/**
 * Configuration Supabase lue depuis .env.local (voir .env.example).
 * La clé « publishable » (ou anon) est publique par conception : la sécurité
 * repose sur la Row Level Security de la base, jamais sur le secret de cette clé.
 */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export function isSupabaseConfigured(): boolean {
  return SUPABASE_URL.startsWith("http") && SUPABASE_KEY.length > 0;
}

/** Durée de validité des URL signées vers les pièces justificatives (cahier des charges : 60 s). */
export const SIGNED_URL_TTL_SECONDS = 60;
