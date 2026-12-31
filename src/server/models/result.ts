import "server-only";
import type { PostgrestError } from "@supabase/supabase-js";
import { dbErrorMessage } from "@/server/db/errors";

/**
 * Résultat d'une écriture dans un model : succès avec données, ou message d'erreur
 * déjà traduit en français. Les controllers n'ont jamais à manipuler d'erreur PostgreSQL.
 */
export type Result<T = null> = { ok: true; data: T } | { ok: false; message: string };

export const success = <T>(data: T): Result<T> => ({ ok: true, data });

export const failure = (error: PostgrestError | null | undefined | string, fallback?: string): Result<never> => ({
  ok: false,
  message: typeof error === "string" ? error : dbErrorMessage(error, fallback),
});

/** Échappe les jokers LIKE d'une recherche saisie par l'utilisateur. */
export function likePattern(q: string) {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}
