import type { PostgrestError } from "@supabase/supabase-js";

/** Messages des contraintes CHECK / UNIQUE, en français. */
const CONSTRAINTS: Record<string, string> = {
  transactions_receipt_required: "La pièce justificative est obligatoire pour une dépense.",
  transactions_transfer_target: "Un virement doit avoir un compte cible.",
  transactions_transfer_distinct: "Choisissez deux comptes différents.",
  transactions_category_required: "Choisissez une catégorie.",
  transactions_rejection_reason_required: "Indiquez le motif du rejet.",
  transactions_amount_check: "Le montant doit être supérieur à 0.",
  transactions_reverses_id_key: "Cette transaction a déjà été contre-passée.",
  categories_name_type_key: "Une catégorie de ce nom existe déjà pour ce type.",
  accounts_name_check: "Saisissez un nom.",
};

/**
 * Traduit une erreur PostgreSQL / PostgREST en message lisible.
 * Les triggers de la base lèvent déjà des messages en français (codes 42501, 23514).
 */
export function dbErrorMessage(
  error: PostgrestError | null | undefined,
  fallback = "L'opération n'a pas pu être enregistrée.",
): string {
  if (!error) return fallback;
  for (const [name, message] of Object.entries(CONSTRAINTS)) {
    if (error.message.includes(name)) return message;
  }
  if (/row-level security|permission denied/i.test(error.message)) {
    return "Votre rôle ne permet pas cette opération.";
  }
  if (["42501", "23514", "P0001"].includes(error.code)) return error.message;
  if (error.code === "23505") return "Cet élément existe déjà.";
  if (error.code === "23503") return "Cet élément est utilisé ailleurs et ne peut pas être supprimé.";
  return fallback;
}
