import { z } from "zod";

/** Fiche personnelle d'un collaborateur (écran « Mon profil »). */

/** Champ texte obligatoire. */
const required = (max: number, missing: string) =>
  z
    .string({ error: missing })
    .trim()
    .min(1, { error: missing })
    .max(max, { error: `${max} caractères au maximum.` });

export const profileSchema = z.object({
  last_name: required(80, "Saisissez votre nom."),
  // Le prénom est facultatif (certaines personnes n'en ont pas).
  first_name: z
    .string()
    .trim()
    .max(80, { error: "80 caractères au maximum." })
    .transform((s) => (s.length ? s : null)),
  id_document: required(40, "Saisissez votre numéro de CIN ou de passeport."),
  phone: required(30, "Saisissez votre numéro de téléphone.").refine((v) => /^\+?[\d\s.()-]{6,}$/.test(v), {
    error: "Numéro invalide : chiffres, espaces et « + » uniquement (ex. : +261 34 00 000 00).",
  }),
  address: required(300, "Saisissez votre adresse complète."),
});
