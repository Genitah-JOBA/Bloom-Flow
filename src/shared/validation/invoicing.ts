import { z } from "zod";
import { CURRENCIES, paymentDetailsShape } from "@/shared/validation/treasury";

/**
 * Schémas Zod partagés (formulaires + Server Actions) pour la facturation (Phase 3).
 * Nombres saisis à la française : « 1 250 000,50 », « 12,5 ».
 */

const SPACES = /[\s\u00a0\u202f]/g;

const id = (label: string) => z.uuid({ error: `Choisissez ${label}.` });
const date = z.iso.date({ error: "Saisissez une date valide." });

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `${max} caractères au maximum.` })
    .transform((s) => (s.length ? s : null))
    .nullable()
    .optional();

/** Nombre décimal saisi à la française, borné. */
export function decimal({
  label,
  decimals,
  min = 0,
  max = 9_999_999_999_999,
  minExclusive = false,
}: {
  label: string;
  decimals: number;
  min?: number;
  max?: number;
  minExclusive?: boolean;
}) {
  const pattern = new RegExp(`^\\d{1,13}([.]\\d{1,${decimals}})?$`);
  return z
    .union([z.number(), z.string()])
    .transform((v) => (typeof v === "number" ? String(v) : v.trim().replace(SPACES, "").replace(",", ".")))
    .pipe(
      z
        .string()
        .min(1, { error: `Saisissez ${label}.` })
        .regex(pattern, { error: `${label[0]!.toUpperCase()}${label.slice(1)} invalide : ${decimals} décimale${decimals > 1 ? "s" : ""} au plus.` }),
    )
    .transform(Number)
    .refine((n) => (minExclusive ? n > min : n >= min) && n <= max, {
      error: minExclusive ? `${label[0]!.toUpperCase()}${label.slice(1)} doit être supérieur à ${min}.` : `Entre ${min} et ${max}.`,
    });
}

// --- Clients ------------------------------------------------------------------

const clientFields = z.object({
  kind: z.enum(["company", "individual"], { error: "Choisissez le type de client." }),
  name: z.string().trim().min(1, { error: "Saisissez le nom du client." }).max(150, { error: "150 caractères au maximum." }),
  contact_name: optionalText(120),
  email: z
    .string()
    .trim()
    .max(160)
    .transform((s) => (s.length ? s : null))
    .pipe(z.email({ error: "Adresse email invalide." }).nullable()),
  phone: optionalText(40),
  address: optionalText(400),
  nif: optionalText(40),
  stat: optionalText(40),
  rcs: optionalText(60),
  cin: optionalText(40),
});

/** Un particulier n'a ni contact, ni STAT, ni RCS ; une entreprise n'a pas de CIN (règle aussi vérifiée par la base). */
function byKind<T extends z.output<typeof clientFields>>(c: T): T {
  return c.kind === "individual"
    ? { ...c, contact_name: null, stat: null, rcs: null }
    : { ...c, cin: null };
}

export const clientSchema = clientFields.transform(byKind);
export const updateClientSchema = clientFields.extend({ id: id("un client") }).transform(byKind);

// --- Devis et factures ----------------------------------------------------------

export const lineSchema = z.object({
  description: z.string().trim().min(1, { error: "Saisissez une désignation." }).max(500, { error: "500 caractères au maximum." }),
  quantity: decimal({ label: "la quantité", decimals: 3, min: 0, minExclusive: true, max: 999_999_999 }),
  unit_price: decimal({ label: "le prix unitaire", decimals: 2 }),
  tax_rate: decimal({ label: "le taux de TVA", decimals: 2, max: 100 }),
  discount_rate: decimal({ label: "la remise", decimals: 2, max: 100 }),
});

export type LineErrors = Partial<Record<keyof z.input<typeof lineSchema>, string>>;

export const draftSchema = z
  .object({
    id: z.uuid().optional().or(z.literal("").transform(() => undefined)),
    type: z.enum(["quote", "invoice"], { error: "Type de document invalide." }),
    client_id: id("un client"),
    currency: z.enum(CURRENCIES, { error: "Choisissez une devise." }),
    issue_date: date,
    /** Délai en jours : validité du devis ou délai de paiement de la facture. Vide = sans échéance. */
    delay_days: z
      .string()
      .trim()
      .transform((s) => (s.length ? s : null))
      .pipe(
        z
          .string()
          .regex(/^\d{1,3}$/, { error: "Nombre de jours entre 0 et 365." })
          .transform(Number)
          .refine((n) => n <= 365, { error: "Nombre de jours entre 0 et 365." })
          .nullable(),
      ),
    notes: optionalText(2000),
    items: z
      .string()
      .transform((s, ctx) => {
        try {
          return JSON.parse(s) as unknown;
        } catch {
          ctx.addIssue({ code: "custom", message: "Lignes illisibles." });
          return z.NEVER;
        }
      })
      .pipe(z.array(lineSchema).min(1, { error: "Ajoutez au moins une ligne." }).max(200, { error: "200 lignes au maximum." })),
    intent: z.enum(["save", "issue"]).default("save"),
  });

export const docIdSchema = z.object({ id: id("un document") });

export const paymentSchema = z.object({
  id: id("une facture"),
  account_id: id("le compte crédité"),
  payment_date: date,
  category_id: id("une catégorie"),
  ...paymentDetailsShape,
});

// --- Entreprise (mentions légales) ---------------------------------------------

export const companySchema = z.object({
  legal_name: z.string().trim().min(1, { error: "Saisissez la raison sociale." }).max(150),
  address: optionalText(400),
  phone: optionalText(60),
  email: z
    .string()
    .trim()
    .max(160)
    .transform((s) => (s.length ? s : null))
    .pipe(z.email({ error: "Adresse email invalide." }).nullable()),
  website: optionalText(160),
  nif: optionalText(40),
  stat: optionalText(40),
  rcs: optionalText(60),
  bank_details: optionalText(400),
  mobile_money: optionalText(200),
  invoice_footer: optionalText(1000),
  default_tax_rate: decimal({ label: "le taux de TVA", decimals: 2, max: 100 }),
  payment_terms_days: z.coerce.number({ error: "Nombre de jours." }).int().min(0, { error: "Entre 0 et 365." }).max(365, { error: "Entre 0 et 365." }),
  quote_validity_days: z.coerce.number({ error: "Nombre de jours." }).int().min(1, { error: "Entre 1 et 365." }).max(365, { error: "Entre 1 et 365." }),
  /** Taux de change vers l'ariary (tableau de bord) : vide = non renseigné. */
  eur_rate: optionalRate("le taux de l'euro"),
  usd_rate: optionalRate("le taux du dollar"),
});

function optionalRate(label: string) {
  return z.union([
    z.literal("").transform(() => null),
    decimal({ label, decimals: 4, min: 0, minExclusive: true, max: 99_999_999_999 }),
  ]);
}
