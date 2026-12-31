import type { UserRole } from "@/shared/types/database.types";

/**
 * Matrice des permissions (RBAC) — cahier des charges V1.3, section 2.
 * Sert à l'interface (menus, boutons) et aux vérifications des Server Actions.
 * La base applique les mêmes règles par RLS : ce fichier ne remplace jamais la RLS.
 */
export const ROLES = ["dg", "cto", "admin", "investor"] as const satisfies readonly UserRole[];

export const ROLE_LABELS: Record<UserRole, string> = {
  dg: "Directeur général",
  cto: "Directeur technique",
  admin: "Directeur financier",
  investor: "Investisseur",
};

export const PERMISSIONS = {
  /** Tableau de bord & soldes (global). */
  "dashboard.view": ["dg", "cto", "admin"],
  /** Consultation de toutes les transactions (l'Investisseur en lecture seule). */
  "transactions.viewAll": ["admin", "investor"],
  /** Consultation de ses propres demandes. */
  "transactions.viewOwn": ["dg", "cto", "admin"],
  /** Saisie d'une demande de dépense (avec reçu). */
  "expenses.submit": ["dg", "cto", "admin"],
  /** Validation / rejet des dépenses. */
  "expenses.approve": ["admin"],
  /** Entrées & virements internes. */
  "treasury.record": ["admin"],
  /** Gestion devis & factures, clients. */
  "invoices.manage": ["admin"],
  /** Comptes & catégories. */
  "settings.manage": ["admin"],
  /** Export PDF des transactions. */
  "transactions.exportPdf": ["admin", "investor"],
  /** Exports comptables CSV / Excel. */
  "transactions.exportSheets": ["admin"],
  /** Journal d'audit. */
  "audit.view": ["admin"],
  /** Utilisateurs & rôles. */
  "users.manage": ["admin"],
} as const satisfies Record<string, readonly UserRole[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: UserRole | null | undefined, permission: Permission): boolean {
  return role != null && (PERMISSIONS[permission] as readonly UserRole[]).includes(role);
}

/** Libellés lisibles des permissions, pour l'écran « Vos accès ». */
export const PERMISSION_LABELS: Record<Permission, string> = {
  "dashboard.view": "Tableau de bord et soldes",
  "transactions.viewAll": "Consultation de toutes les transactions",
  "transactions.viewOwn": "Consultation de vos demandes",
  "expenses.submit": "Saisie de demandes de dépense",
  "expenses.approve": "Validation et rejet des dépenses",
  "treasury.record": "Entrées et virements internes",
  "invoices.manage": "Devis, factures et clients",
  "settings.manage": "Comptes et catégories",
  "transactions.exportPdf": "Export PDF des transactions",
  "transactions.exportSheets": "Exports CSV et Excel",
  "audit.view": "Journal d'audit",
  "users.manage": "Utilisateurs et rôles",
};

/** Premier écran après connexion : le tableau de bord, ou le journal pour l'Investisseur. */
export function homePathFor(role: UserRole | null | undefined): string {
  if (can(role, "dashboard.view")) return "/tableau-de-bord";
  if (can(role, "transactions.viewAll") || can(role, "transactions.viewOwn")) return "/transactions";
  return "/parametres/mode-d-emploi";
}
