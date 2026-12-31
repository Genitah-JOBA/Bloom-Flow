import "server-only";
import { signedReceiptUrl } from "@/server/models/receipt.model";
import { getCurrentUser } from "@/server/services/session.service";

/**
 * URL signée d'une pièce justificative. « unauthenticated » si personne n'est connecté,
 * null si la pièce est introuvable ou interdite (les politiques Storage décident).
 */
export async function loadReceiptUrl(path: string): Promise<string | null | "unauthenticated"> {
  const user = await getCurrentUser();
  if (!user) return "unauthenticated";
  return signedReceiptUrl(path);
}
