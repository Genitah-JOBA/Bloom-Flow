/**
 * Types du domaine, partagés par le back (models, controllers) et le front (views).
 * Aucun code ici : uniquement des formes de données.
 */
import type {
  TransactionFlow,
  AccountType,
  CurrencyCode,
  InvoiceStatus,
  Tables,
  TransactionStatus,
  TransactionType,
  UserRole,
} from "./database.types";

// --- Utilisateur ------------------------------------------------------------------

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  /** Échéance de la fiche personnelle (null avant la migration 000800). */
  profileDueAt: string | null;
  /** Désactivé automatiquement (fiche incomplète). */
  autoDeactivated: boolean;
};

export type ProfileSummary = { id: string; name: string; isActive: boolean };

// --- Trésorerie -------------------------------------------------------------------

export type Account = Tables<"accounts">;
export type Category = Tables<"categories">;
export type AccountLabel = { id: string; name: string; type: AccountType; currency: CurrencyCode; is_archived: boolean };

export type TransactionView = {
  id: string;
  type: TransactionType;
  status: TransactionStatus;
  amount: number;
  currency: CurrencyCode;
  transaction_date: string;
  notes: string | null;
  rejection_reason: string | null;
  receipt_path: string | null;
  reverses_id: string | null;
  reversed_by_id: string | null;
  account: { id: string; name: string } | null;
  target_account: { id: string; name: string } | null;
  category: { id: string; name: string; color_hex: string } | null;
  created_by: { id: string; name: string };
  approved_by: { id: string; name: string } | null;
  approved_at: string | null;
  created_at: string;
  flow: TransactionFlow;
  /** Détails d'un paiement reçu (entrée sur un compte bancaire ou Mobile Money). */
  payment: { name: string | null; phone: string | null; bank: string | null; account: string | null; sentOn: string | null };
};

export type Paginated<T> = { rows: T[]; total: number; page: number; pageCount: number };

// --- Facturation ------------------------------------------------------------------

export type Client = Tables<"clients">;
export type InvoiceRow = Tables<"invoices">;
export type InvoiceItem = Tables<"invoice_items">;
export type CompanySettings = Tables<"company_settings">;

export type InvoiceListItem = InvoiceRow & { client: { id: string; name: string } | null };

export type InvoiceDetail = InvoiceRow & {
  client: Client;
  items: InvoiceItem[];
  /** Devis d'origine (pour une facture). */
  quote: { id: string; invoice_number: string | null } | null;
  /** Facture issue de ce devis (hors annulées). */
  converted: { id: string; invoice_number: string | null; status: InvoiceStatus } | null;
  /** Encaissement lié (facture payée). */
  payment: { id: string; transaction_date: string; account_name: string } | null;
};

// --- Tableau de bord ----------------------------------------------------------------

export type DashboardAccount = {
  id: string;
  name: string;
  type: AccountType;
  currency: CurrencyCode;
  balance: number;
  /** Null si le taux de la devise n'est pas renseigné. */
  balance_mga: number | null;
};

export type DashboardSummary = {
  today: string;
  /** Devise des montants « *_mga » : MGA (Ensemble, National) ou EUR (International). */
  display_currency: "MGA" | "EUR";
  accounts: DashboardAccount[];
  /** Devises utilisées sans taux de conversion : exclues des totaux en ariary. */
  missing_rates: CurrencyCode[];
  consolidated_mga: number;
  month_income_mga: number;
  month_expense_mga: number;
  unpaid: { count: number; total_mga: number };
  overdue: {
    count: number;
    total_mga: number;
    /** Détail réservé au Directeur financier (vide pour les autres rôles). */
    items: { id: string; invoice_number: string; client: string; total_ttc: number; currency: CurrencyCode; due_date: string }[];
  };
  pending: { count: number; total_mga: number };
};

export type MonthlyPoint = { month: string; income: number; expense: number };
export type CategoryShare = { category_id: string; name: string; color_hex: string; total: number };

// --- Journal d'audit et utilisateurs --------------------------------------------------

export type AuditEntry = {
  id: number;
  table_name: string;
  record_id: string | null;
  action: "INSERT" | "UPDATE" | "DELETE";
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  performed_by: { id: string; name: string } | null;
  created_at: string;
};

export type Profile = Tables<"profiles">;
/** Informations personnelles (la personne elle-même et le Directeur financier). */
export type ProfileDetails = Pick<Tables<"profile_details">, "last_name" | "first_name" | "id_document" | "phone" | "address">;

/** Notification interne (demande soumise par un autre cadre). */
export type AppNotification = Tables<"notifications">;
