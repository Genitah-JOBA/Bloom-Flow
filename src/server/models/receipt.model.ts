import "server-only";
import { createClient } from "@/server/db/supabase";
import { SIGNED_URL_TTL_SECONDS } from "@/shared/config";

/**
 * Model « justificatifs » : fichiers du bucket privé `receipts` (Supabase Storage).
 * Les politiques Storage décident : le déposant voit ses pièces, le Directeur financier toutes.
 */

export async function removeReceipt(path: string): Promise<void> {
  const supabase = await createClient();
  await supabase.storage.from("receipts").remove([path]);
}

/** URL signée de courte durée, ou null si la pièce est introuvable ou interdite. */
export async function signedReceiptUrl(path: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from("receipts").createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
  return error ? null : (data?.signedUrl ?? null);
}
