/** Libellés du journal d'audit : tables, actions et champs, en français. */

export const TABLE_LABEL: Record<string, string> = {
  profiles: "Utilisateur",
  accounts: "Compte",
  categories: "Catégorie",
  transactions: "Transaction",
  clients: "Client",
  invoices: "Devis / facture",
  invoice_items: "Ligne de devis / facture",
  company_settings: "Entreprise",
  profile_details: "Fiche personnelle",
};

export const ACTION_LABEL = { INSERT: "Création", UPDATE: "Modification", DELETE: "Suppression" } as const;

export const FIELD_LABEL: Record<string, string> = {
  full_name: "Nom",
  email: "Email",
  role: "Rôle",
  department: "Service",
  is_active: "Actif",
  profile_due_at: "Échéance de la fiche",
  auto_deactivated_at: "Désactivé automatiquement le",
  name: "Nom",
  type: "Type",
  currency: "Devise",
  balance: "Solde",
  initial_balance: "Solde initial",
  is_archived: "Archivé",
  color_hex: "Couleur",
  account_id: "Compte",
  target_account_id: "Compte cible",
  category_id: "Catégorie",
  amount: "Montant",
  status: "Statut",
  receipt_path: "Justificatif",
  transaction_date: "Date",
  notes: "Notes",
  rejection_reason: "Motif de rejet",
  approved_by: "Validé par",
  approved_at: "Validé le",
  reverses_id: "Contre-passe",
  invoice_number: "Numéro",
  client_id: "Client",
  issue_date: "Date",
  due_date: "Échéance",
  subtotal_ht: "Total HT",
  tax_total: "TVA",
  total_ttc: "Total TTC",
  transaction_id: "Encaissement",
  quote_id: "Devis d'origine",
  description: "Désignation",
  quantity: "Quantité",
  unit_price: "Prix unitaire",
  tax_rate: "TVA %",
  discount_rate: "Remise %",
  kind: "Type de client",
  nif: "NIF",
  stat: "STAT",
  rcs: "RCS",
  cin: "CIN",
  last_name: "Nom",
  first_name: "Prénom",
  id_document: "CIN / passeport",
  phone: "Téléphone",
  address: "Adresse",
  eur_rate: "Taux EUR",
  usd_rate: "Taux USD",
};

/** Champs techniques omis du détail. */
export const HIDDEN_FIELDS = new Set(["id", "created_at", "updated_at", "created_by", "singleton", "issued_at", "position", "line_total"]);

/** Lien vers l'élément concerné, quand un écran existe. */
export function recordHref(table: string, id: string | null): string | null {
  if (!id) return null;
  if (table === "transactions") return `/transactions/${id}`;
  if (table === "invoices") return `/factures/${id}`;
  if (table === "clients") return `/clients/${id}`;
  if (table === "profiles" || table === "profile_details") return "/utilisateurs";
  return null;
}
