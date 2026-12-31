import { z } from "zod";

/**
 * Schémas Zod partagés (formulaires + Server Actions) pour la trésorerie.
 * Les montants sont saisis à la française (« 1 250 000,50 ») et convertis en nombre
 * à 2 décimales ; la base les stocke en NUMERIC(15,2).
 */

const SPACES = /[\s\u00a0\u202f]/g;

function amount({ allowZero = false, allowNegative = false } = {}) {
  return z
    .string({ error: "Saisissez un montant." })
    .trim()
    .min(1, { error: "Saisissez un montant." })
    .transform((s) => s.replace(SPACES, "").replace(",", ".").replace("\u2212", "-"))
    .pipe(
      z.string().regex(allowNegative ? /^-?\d{1,13}(\.\d{1,2})?$/ : /^\d{1,13}(\.\d{1,2})?$/, {
        error: "Montant invalide : chiffres uniquement, 2 décimales au plus.",
      }),
    )
    .transform(Number)
    .refine((n) => allowZero || n > 0, { error: "Le montant doit être supérieur à 0." });
}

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

export const ACCOUNT_TYPES = ["cash", "bank", "mobile_money"] as const;
export const CURRENCIES = ["MGA", "EUR", "USD"] as const;

export const ACCOUNT_TYPE_LABELS: Record<(typeof ACCOUNT_TYPES)[number], string> = {
  cash: "Caisse",
  bank: "Banque",
  mobile_money: "Mobile Money",
};

const accountName = z
  .string()
  .trim()
  .min(1, { error: "Saisissez un nom." })
  .max(80, { error: "80 caractères au maximum." });

export const createAccountSchema = z.object({
  name: accountName,
  type: z.enum(ACCOUNT_TYPES, { error: "Choisissez un type." }),
  currency: z.enum(CURRENCIES, { error: "Choisissez une devise." }),
  initial_balance: amount({ allowZero: true, allowNegative: true }),
});

export const updateAccountSchema = z.object({
  id: id("un compte"),
  name: accountName,
  type: z.enum(ACCOUNT_TYPES, { error: "Choisissez un type." }),
  // Modifiables seulement tant que le compte n'a aucun mouvement (vérifié par la base).
  currency: z.enum(CURRENCIES, { error: "Choisissez une devise." }),
  initial_balance: amount({ allowZero: true, allowNegative: true }),
});

export const categorySchema = z.object({
  name: z.string().trim().min(1, { error: "Saisissez un nom." }).max(60, { error: "60 caractères au maximum." }),
  type: z.enum(["income", "expense"], { error: "Choisissez un type." }),
  color_hex: z.string().regex(/^#[0-9A-Fa-f]{6}$/, { error: "Couleur invalide." }),
});

export const updateCategorySchema = categorySchema.omit({ type: true }).extend({ id: id("une catégorie") });

/** Demande de dépense (brouillon ou soumission). */
export const expenseSchema = z.object({
  account_id: id("le compte imputé"),
  category_id: id("une catégorie"),
  amount: amount(),
  transaction_date: date,
  notes: z
    .string()
    .trim()
    .min(3, { error: "Décrivez le motif de la dépense." })
    .max(1000, { error: "1 000 caractères au maximum." }),
  // Facultatif : on demande l'accord avant d'acheter ; le reçu se joint après validation.
  receipt_path: z
    .string()
    .optional()
    .transform((s) => (s ? s : null)),
  intent: z.enum(["draft", "submit"]),
});

/** Ajout du reçu sur une dépense validée (après l'achat). */
export const attachReceiptSchema = z.object({
  id: id("une dépense"),
  receipt_path: z.string().min(1, { error: "Joignez la photo du reçu ou la facture PDF." }),
});

/** Flux d'une opération : interne à l'entreprise, ou externe (avec un client). */
export const FLOWS = ["internal", "external"] as const;
export const FLOW_LABELS: Record<(typeof FLOWS)[number], string> = { internal: "Interne", external: "Externe" };

/**
 * Détails d'un paiement reçu. Exigés selon le compte crédité (voir paymentDetailsErrors) :
 * Mobile Money : nom et numéro de l'émetteur, date de l'envoi ;
 * Banque : nom de la banque, nom de l'émetteur, date de l'envoi (numéro de compte facultatif).
 */
export const paymentDetailsShape = {
  payer_name: optionalText(120),
  payer_phone: z
    .string()
    .trim()
    .max(40, { error: "40 caractères au maximum." })
    .refine((s) => !s || /^\+?[\d\s.()-]{6,}$/.test(s), { error: "Numéro invalide." })
    .transform((s) => (s.length ? s : null))
    .nullable()
    .optional(),
  payer_bank: optionalText(120),
  payer_account: optionalText(60),
  sent_on: z
    .string()
    .optional()
    .transform((s) => (s ? s : null))
    .pipe(z.iso.date({ error: "Saisissez une date valide." }).nullable()),
};

type PaymentDetails = { payer_name?: string | null; payer_phone?: string | null; payer_bank?: string | null; sent_on?: string | null };

/** Champs manquants selon le type du compte crédité ; null si tout est en ordre. */
export function paymentDetailsErrors(
  accountType: (typeof ACCOUNT_TYPES)[number] | undefined,
  d: PaymentDetails,
  receivedOn: string,
): Record<string, string[]> | null {
  const errors: Record<string, string[]> = {};
  if (accountType === "mobile_money") {
    if (!d.payer_name) errors.payer_name = ["Indiquez le nom de l'émetteur."];
    if (!d.payer_phone) errors.payer_phone = ["Indiquez le numéro de l'émetteur."];
  } else if (accountType === "bank") {
    if (!d.payer_bank) errors.payer_bank = ["Indiquez le nom de la banque."];
    if (!d.payer_name) errors.payer_name = ["Indiquez le nom de l'émetteur."];
  } else {
    return null;
  }
  if (!d.sent_on) errors.sent_on = ["Indiquez la date de l'envoi."];
  else if (d.sent_on > receivedOn) errors.sent_on = ["L'envoi ne peut pas être postérieur à l'encaissement."];
  return Object.keys(errors).length ? errors : null;
}

export const incomeSchema = z.object({
  account_id: id("le compte crédité"),
  category_id: id("une catégorie"),
  amount: amount(),
  transaction_date: date,
  notes: optionalText(1000),
  flow: z.enum(FLOWS, { error: "Choisissez l'origine de l'entrée." }),
  ...paymentDetailsShape,
});

export const transferSchema = z
  .object({
    account_id: id("le compte à débiter"),
    target_account_id: id("le compte à créditer"),
    amount: amount(),
    transaction_date: date,
    notes: optionalText(1000),
  })
  .refine((v) => v.account_id !== v.target_account_id, {
    error: "Choisissez deux comptes différents.",
    path: ["target_account_id"],
  });

export const rejectSchema = z.object({
  id: id("une demande"),
  rejection_reason: z
    .string()
    .trim()
    .min(3, { error: "Indiquez le motif du rejet." })
    .max(500, { error: "500 caractères au maximum." }),
});

export const reversalSchema = z.object({
  id: id("une transaction"),
  notes: z
    .string()
    .trim()
    .min(3, { error: "Indiquez la raison de la contre-passation." })
    .max(500, { error: "500 caractères au maximum." }),
});

/** Pièces justificatives acceptées (alignées sur le bucket « receipts »). */
export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;
export const RECEIPT_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "application/pdf": "pdf",
};

/** Filtres du journal des opérations (paramètres d'URL). Une valeur invalide est ignorée. */
export const journalFiltersSchema = z.object({
  du: z.iso.date().optional().catch(undefined),
  au: z.iso.date().optional().catch(undefined),
  compte: z.uuid().optional().catch(undefined),
  categorie: z.uuid().optional().catch(undefined),
  type: z.enum(["income", "expense", "transfer"]).optional().catch(undefined),
  flux: z.enum(["interne", "externe"]).optional().catch(undefined),
  statut: z.enum(["draft", "pending_approval", "approved", "rejected"]).optional().catch(undefined),
  par: z.uuid().optional().catch(undefined),
  q: z.string().trim().max(100).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10000).optional().catch(undefined),
});
export type JournalFilters = z.infer<typeof journalFiltersSchema>;
