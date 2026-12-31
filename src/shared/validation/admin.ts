import { z } from "zod";
import { ROLES } from "@/shared/permissions";

/** Schémas Zod de l'administration (Phase 4) : utilisateurs, journal d'audit, exports. */

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `${max} caractères au maximum.` })
    .transform((s) => (s.length ? s : null))
    .nullable()
    .optional();

export const updateUserSchema = z.object({
  id: z.uuid({ error: "Utilisateur introuvable." }),
  full_name: z.string().trim().min(1, { error: "Saisissez le nom complet." }).max(120, { error: "120 caractères au maximum." }),
  department: optionalText(80),
  role: z.enum(ROLES, { error: "Choisissez un rôle." }),
});

/** Activation / désactivation d'un compte (bouton dédié). */
export const setActiveSchema = z.object({
  id: z.uuid({ error: "Utilisateur introuvable." }),
  active: z.enum(["true", "false"]).transform((v) => v === "true"),
});

export const inviteUserSchema = z.object({
  email: z.email({ error: "Adresse email invalide." }).trim().toLowerCase(),
  full_name: z.string().trim().min(1, { error: "Saisissez le nom complet." }).max(120, { error: "120 caractères au maximum." }),
  role: z.enum(ROLES, { error: "Choisissez un rôle." }),
});

export const AUDITED_TABLES = [
  "profiles",
  "accounts",
  "categories",
  "transactions",
  "clients",
  "invoices",
  "invoice_items",
  "company_settings",
  "profile_details",
] as const;

export const auditFiltersSchema = z.object({
  table: z.enum(AUDITED_TABLES).optional().catch(undefined),
  action: z.enum(["INSERT", "UPDATE", "DELETE"]).optional().catch(undefined),
  par: z.uuid().optional().catch(undefined),
  du: z.iso.date().optional().catch(undefined),
  au: z.iso.date().optional().catch(undefined),
  record: z.uuid().optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10000).optional().catch(undefined),
});
export type AuditFiltersInput = z.infer<typeof auditFiltersSchema>;

export const EXPORT_FORMATS = ["csv", "xlsx", "pdf"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];
