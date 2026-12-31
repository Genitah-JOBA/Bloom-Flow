import "server-only";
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
  clients_name_check: "Saisissez le nom du client.",
  clients_individual_fields: "Un particulier n'a ni contact principal, ni STAT, ni RCS.",
  clients_company_fields: "Le numéro de CIN est réservé aux particuliers.",
  invoices_client_id_fkey: "Ce client a des devis ou des factures : il ne peut pas être supprimé.",
  invoices_due_after_issue: "L'échéance ne peut pas précéder la date du document.",
  invoices_one_invoice_per_quote: "Ce devis a déjà été converti en facture.",
  invoice_items_description_check: "Chaque ligne doit avoir une désignation.",
  invoice_items_quantity_check: "La quantité doit être supérieure à 0.",
  invoice_items_unit_price_check: "Le prix unitaire ne peut pas être négatif.",
  invoice_items_tax_rate_check: "Le taux de TVA doit être compris entre 0 et 100 %.",
  invoice_items_discount_rate_check: "La remise doit être comprise entre 0 et 100 %.",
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
  if (["42501", "23514", "P0001", "P0002"].includes(error.code)) return error.message;
  if (error.code === "23505") return "Cet élément existe déjà.";
  if (error.code === "23503") return "Cet élément est utilisé ailleurs et ne peut pas être supprimé.";
  return fallback;
}
