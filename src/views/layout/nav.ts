import type { Permission } from "@/shared/permissions";

export type NavIcon =
  | "guide"
  | "notifications"
  | "dashboard"
  | "transactions"
  | "expenses"
  | "approvals"
  | "invoices"
  | "clients"
  | "accounts"
  | "audit"
  | "users"
  | "palette"
  | "company";

export type NavGroup = "Pilotage" | "Facturation" | "Administration" | "Paramètres";
export const NAV_GROUPS: NavGroup[] = ["Pilotage", "Facturation", "Administration", "Paramètres"];

/** Compteur affiché à droite d'un lien (calculé côté serveur). */
export type NavBadges = Partial<Record<string, { count: number; label: string; tone: "brand" | "warning" }>>;

export type NavItem = {
  group: NavGroup;
  href: string;
  label: string;
  icon: NavIcon;
  /** Au moins une de ces permissions est requise. Absent = tout utilisateur actif. */
  anyOf?: Permission[];
  /** Phase du planning où l'écran sera livré ; absent = déjà disponible. */
  phase?: 2 | 3 | 4;
};

/** Navigation principale, filtrée selon la matrice RBAC. */
export const NAV_ITEMS: NavItem[] = [
  { group: "Pilotage", href: "/tableau-de-bord", label: "Tableau de bord", icon: "dashboard", anyOf: ["dashboard.view"] },
  { group: "Pilotage", href: "/transactions", label: "Transactions", icon: "transactions", anyOf: ["transactions.viewAll", "transactions.viewOwn"] },
  { group: "Pilotage", href: "/depenses", label: "Mes demandes", icon: "expenses", anyOf: ["expenses.submit"] },
  { group: "Pilotage", href: "/notifications", label: "Notifications", icon: "notifications", anyOf: ["expenses.submit"] },
  { group: "Pilotage", href: "/validation", label: "Validation", icon: "approvals", anyOf: ["expenses.approve"] },
  { group: "Facturation", href: "/factures", label: "Devis et factures", icon: "invoices", anyOf: ["invoices.manage"] },
  { group: "Facturation", href: "/clients", label: "Clients", icon: "clients", anyOf: ["invoices.manage"] },
  { group: "Administration", href: "/comptes", label: "Comptes et catégories", icon: "accounts", anyOf: ["settings.manage"] },
  { group: "Administration", href: "/entreprise", label: "Entreprise", icon: "company", anyOf: ["invoices.manage"] },
  { group: "Administration", href: "/journal", label: "Journal d'audit", icon: "audit", anyOf: ["audit.view"] },
  { group: "Administration", href: "/utilisateurs", label: "Utilisateurs", icon: "users", anyOf: ["users.manage"] },
  { group: "Paramètres", href: "/parametres/mode-d-emploi", label: "Mode d'emploi", icon: "guide" },
  { group: "Paramètres", href: "/parametres/charte", label: "Charte graphique", icon: "palette" },
];
