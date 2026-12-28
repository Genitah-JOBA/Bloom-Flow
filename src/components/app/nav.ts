import type { Permission } from "@/lib/auth/permissions";

export type NavIcon =
  | "home"
  | "dashboard"
  | "transactions"
  | "expenses"
  | "approvals"
  | "invoices"
  | "clients"
  | "accounts"
  | "audit"
  | "users"
  | "palette";

export type NavItem = {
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
  { href: "/", label: "Accueil", icon: "home" },
  { href: "/tableau-de-bord", label: "Tableau de bord", icon: "dashboard", anyOf: ["dashboard.view"], phase: 4 },
  { href: "/transactions", label: "Transactions", icon: "transactions", anyOf: ["transactions.viewAll", "transactions.viewOwn"] },
  { href: "/depenses", label: "Mes demandes", icon: "expenses", anyOf: ["expenses.submit"] },
  { href: "/validation", label: "Validation", icon: "approvals", anyOf: ["expenses.approve"] },
  { href: "/factures", label: "Devis et factures", icon: "invoices", anyOf: ["invoices.manage"], phase: 3 },
  { href: "/clients", label: "Clients", icon: "clients", anyOf: ["invoices.manage"], phase: 3 },
  { href: "/comptes", label: "Comptes et catégories", icon: "accounts", anyOf: ["settings.manage"] },
  { href: "/journal", label: "Journal d'audit", icon: "audit", anyOf: ["audit.view"], phase: 4 },
  { href: "/utilisateurs", label: "Utilisateurs", icon: "users", anyOf: ["users.manage"], phase: 4 },
  { href: "/charte", label: "Charte graphique", icon: "palette" },
];
