import { z } from "zod";

/** Schémas partagés entre les formulaires (client) et les Server Actions (serveur). */

export const signInSchema = z.object({
  email: z.email({ error: "Saisissez une adresse email valide." }).trim().toLowerCase(),
  password: z.string().min(1, { error: "Saisissez votre mot de passe." }),
});

export const forgotPasswordSchema = z.object({
  email: z.email({ error: "Saisissez une adresse email valide." }).trim().toLowerCase(),
});

export const PASSWORD_MIN_LENGTH = 10;

export const newPasswordSchema = z
  .object({
    password: z
      .string()
      .min(PASSWORD_MIN_LENGTH, { error: `Au moins ${PASSWORD_MIN_LENGTH} caractères.` })
      .max(72, { error: "72 caractères au maximum." }),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    error: "Les deux mots de passe ne correspondent pas.",
    path: ["confirm"],
  });

/** État renvoyé par une Server Action de formulaire. */
export type FormState = {
  ok?: boolean;
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  values?: Record<string, string>;
};
