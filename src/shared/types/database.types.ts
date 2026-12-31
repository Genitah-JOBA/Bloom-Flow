/**
 * Types du schéma BloomFlow (supabase/migrations/20261220000100_socle.sql).
 *
 * Écrits à la main pour la Phase 1. Une fois le projet Supabase créé, régénérez-les :
 *   npx supabase gen types typescript --project-id <id> > src/lib/supabase/database.types.ts
 *
 * Les montants NUMERIC(15,2) arrivent en `number` via PostgREST : ne faites jamais
 * de calcul monétaire côté client, la base fait foi (triggers et RPC).
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type UserRole = "dg" | "cto" | "admin" | "investor";
export type AccountType = "cash" | "bank" | "mobile_money";
export type CurrencyCode = "MGA" | "EUR" | "USD";
/** Zone du tableau de bord : tout, comptes en ariary, comptes en devises. */
export type DashboardScope = "all" | "national" | "international";
export type CategoryType = "income" | "expense";
export type ClientKind = "company" | "individual";
export type TransactionType = "income" | "expense" | "transfer";
/** interne : au sein de l'entreprise ; externe : entre l'entreprise et un client. */
export type TransactionFlow = "internal" | "external";
export type TransactionStatus = "draft" | "pending_approval" | "approved" | "rejected";
export type InvoiceType = "quote" | "invoice";
export type InvoiceStatus = "draft" | "sent" | "accepted" | "declined" | "paid" | "overdue" | "cancelled";

type Timestamps = { created_at: string; updated_at: string };

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string;
          email: string;
          role: UserRole;
          department: string | null;
          is_active: boolean;
          /** Date limite pour compléter la fiche personnelle (migration 000800). */
          profile_due_at: string | null;
          auto_deactivated_at: string | null;
        } & Timestamps;
        Insert: never;
        Update: { full_name?: string; department?: string | null; role?: UserRole; is_active?: boolean };
        Relationships: [];
      };
      accounts: {
        Row: {
          id: string;
          name: string;
          type: AccountType;
          currency: CurrencyCode;
          initial_balance: number;
          balance: number;
          is_archived: boolean;
        } & Timestamps;
        Insert: { name: string; type: AccountType; currency?: CurrencyCode; initial_balance?: number };
        Update: { name?: string; type?: AccountType; is_archived?: boolean; currency?: CurrencyCode; initial_balance?: number };
        Relationships: [];
      };
      categories: {
        Row: { id: string; name: string; type: CategoryType; color_hex: string; is_archived: boolean } & Timestamps;
        Insert: { name: string; type: CategoryType; color_hex?: string; is_archived?: boolean };
        Update: { name?: string; color_hex?: string; is_archived?: boolean };
        Relationships: [];
      };
      transactions: {
        Row: {
          id: string;
          account_id: string;
          target_account_id: string | null;
          category_id: string | null;
          type: TransactionType;
          amount: number;
          status: TransactionStatus;
          receipt_path: string | null;
          transaction_date: string;
          notes: string | null;
          rejection_reason: string | null;
          reverses_id: string | null;
          created_by: string;
          approved_by: string | null;
          approved_at: string | null;
          flow: TransactionFlow;
          payer_name: string | null;
          payer_phone: string | null;
          payer_bank: string | null;
          payer_account: string | null;
          sent_on: string | null;
        } & Timestamps;
        Insert: {
          flow?: TransactionFlow;
          payer_name?: string | null;
          payer_phone?: string | null;
          payer_bank?: string | null;
          payer_account?: string | null;
          sent_on?: string | null;
          account_id: string;
          target_account_id?: string | null;
          category_id?: string | null;
          type: TransactionType;
          amount: number;
          status?: TransactionStatus;
          receipt_path?: string | null;
          transaction_date?: string;
          notes?: string | null;
          reverses_id?: string | null;
        };
        Update: {
          account_id?: string;
          target_account_id?: string | null;
          category_id?: string | null;
          amount?: number;
          status?: TransactionStatus;
          receipt_path?: string | null;
          transaction_date?: string;
          notes?: string | null;
          rejection_reason?: string | null;
        };
        Relationships: [
          { foreignKeyName: "transactions_account_id_fkey"; columns: ["account_id"]; isOneToOne: false; referencedRelation: "accounts"; referencedColumns: ["id"] },
          { foreignKeyName: "transactions_target_account_id_fkey"; columns: ["target_account_id"]; isOneToOne: false; referencedRelation: "accounts"; referencedColumns: ["id"] },
          { foreignKeyName: "transactions_category_id_fkey"; columns: ["category_id"]; isOneToOne: false; referencedRelation: "categories"; referencedColumns: ["id"] },
          { foreignKeyName: "transactions_created_by_fkey"; columns: ["created_by"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
          { foreignKeyName: "transactions_approved_by_fkey"; columns: ["approved_by"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ];
      };
      clients: {
        Row: {
          id: string;
          kind: ClientKind;
          name: string;
          contact_name: string | null;
          email: string | null;
          phone: string | null;
          address: string | null;
          nif: string | null;
          stat: string | null;
          rcs: string | null;
          cin: string | null;
        } & Timestamps;
        Insert: {
          kind?: ClientKind;
          name: string;
          contact_name?: string | null;
          email?: string | null;
          phone?: string | null;
          address?: string | null;
          nif?: string | null;
          stat?: string | null;
          rcs?: string | null;
          cin?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["clients"]["Insert"]>;
        Relationships: [];
      };
      invoices: {
        Row: {
          id: string;
          client_id: string;
          /** Attribué à l'émission ; null tant que le document est un brouillon. */
          invoice_number: string | null;
          type: InvoiceType;
          status: InvoiceStatus;
          currency: CurrencyCode;
          issue_date: string;
          due_date: string | null;
          subtotal_ht: number;
          tax_total: number;
          total_ttc: number;
          quote_id: string | null;
          transaction_id: string | null;
          notes: string | null;
          issued_at: string | null;
          created_by: string;
        } & Timestamps;
        Insert: {
          client_id: string;
          type: InvoiceType;
          status?: InvoiceStatus;
          currency?: CurrencyCode;
          issue_date?: string;
          due_date?: string | null;
          quote_id?: string | null;
          notes?: string | null;
        };
        Update: {
          client_id?: string;
          status?: InvoiceStatus;
          currency?: CurrencyCode;
          issue_date?: string;
          due_date?: string | null;
          transaction_id?: string | null;
          notes?: string | null;
        };
        Relationships: [
          { foreignKeyName: "invoices_client_id_fkey"; columns: ["client_id"]; isOneToOne: false; referencedRelation: "clients"; referencedColumns: ["id"] },
        ];
      };
      invoice_items: {
        Row: {
          id: string;
          invoice_id: string;
          position: number;
          description: string;
          quantity: number;
          unit_price: number;
          tax_rate: number;
          discount_rate: number;
          line_total: number;
        } & Timestamps;
        Insert: {
          invoice_id: string;
          position?: number;
          description: string;
          quantity: number;
          unit_price: number;
          tax_rate?: number;
          discount_rate?: number;
        };
        Update: { position?: number; description?: string; quantity?: number; unit_price?: number; tax_rate?: number; discount_rate?: number };
        Relationships: [
          { foreignKeyName: "invoice_items_invoice_id_fkey"; columns: ["invoice_id"]; isOneToOne: false; referencedRelation: "invoices"; referencedColumns: ["id"] },
        ];
      };
      profile_details: {
        Row: {
          id: string;
          last_name: string | null;
          first_name: string | null;
          id_document: string | null;
          phone: string | null;
          address: string | null;
        } & Timestamps;
        Insert: { id: string; last_name?: string | null; first_name?: string | null; id_document?: string | null; phone?: string | null; address?: string | null };
        Update: { last_name?: string | null; first_name?: string | null; id_document?: string | null; phone?: string | null; address?: string | null };
        Relationships: [
          { foreignKeyName: "profile_details_id_fkey"; columns: ["id"]; isOneToOne: true; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ];
      };
      notifications: {
        Row: {
          id: string;
          recipient_id: string;
          kind: "expense_submitted" | "expense_approved" | "expense_rejected" | "account_deactivated";
          transaction_id: string | null;
          actor_id: string | null;
          actor_name: string;
          amount: number | null;
          currency: Database["public"]["Enums"]["currency_code"] | null;
          category_name: string | null;
          notes: string | null;
          reason: string | null;
          read_at: string | null;
          created_at: string;
        };
        Insert: never;
        Update: { read_at?: string | null };
        Relationships: [];
      };
      company_settings: {
        Row: {
          id: string;
          singleton: boolean;
          legal_name: string;
          address: string | null;
          phone: string | null;
          email: string | null;
          website: string | null;
          nif: string | null;
          stat: string | null;
          rcs: string | null;
          bank_details: string | null;
          mobile_money: string | null;
          invoice_footer: string | null;
          default_tax_rate: number;
          payment_terms_days: number;
          quote_validity_days: number;
          eur_rate: number | null;
          usd_rate: number | null;
          updated_at: string;
        };
        Insert: never;
        Update: Partial<Omit<Database["public"]["Tables"]["company_settings"]["Row"], "id" | "singleton" | "updated_at">>;
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: number;
          table_name: string;
          record_id: string | null;
          action: "INSERT" | "UPDATE" | "DELETE";
          old_data: Json | null;
          new_data: Json | null;
          performed_by: string | null;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Views: {
      account_labels: {
        Row: { id: string; name: string; type: AccountType; currency: CurrencyCode; is_archived: boolean };
        Relationships: [];
      };
    };
    Functions: {
      current_user_role: { Args: Record<string, never>; Returns: UserRole | null };
      enforce_my_profile_deadline: { Args: Record<string, never>; Returns: boolean };
      profile_is_complete: { Args: { p_id: string }; Returns: boolean };
      has_role: { Args: { roles: UserRole[] }; Returns: boolean };
      today_mg: { Args: Record<string, never>; Returns: string };
      save_invoice_draft: { Args: { p_id: string | null; p_doc: Json; p_items: Json }; Returns: string };
      convert_quote_to_invoice: { Args: { p_quote_id: string }; Returns: string };
      record_invoice_payment: {
        Args: {
          p_invoice_id: string;
          p_account_id: string;
          p_payment_date: string;
          p_category_id: string;
          p_payer_name?: string | null;
          p_payer_phone?: string | null;
          p_payer_bank?: string | null;
          p_payer_account?: string | null;
          p_sent_on?: string | null;
        };
        Returns: string;
      };
      dashboard_summary: { Args: { p_scope?: DashboardScope }; Returns: Json };
      dashboard_monthly: { Args: { p_months: number; p_scope?: DashboardScope }; Returns: { month: string; income: number; expense: number }[] };
      dashboard_expenses_by_category: {
        Args: { p_months: number; p_scope?: DashboardScope };
        Returns: { category_id: string; name: string; color_hex: string; total: number }[];
      };
    };
    Enums: {
      user_role: UserRole;
      account_type: AccountType;
      currency_code: CurrencyCode;
      category_type: CategoryType;
      transaction_type: TransactionType;
      transaction_status: TransactionStatus;
      invoice_type: InvoiceType;
      invoice_status: InvoiceStatus;
    };
    CompositeTypes: Record<string, never>;
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
export type TablesInsert<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Update"];
