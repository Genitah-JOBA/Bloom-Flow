import "server-only";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/shared/validation/auth";

/** Outils communs aux controllers : lecture des formulaires et réponses d'erreur. */

/** Valeurs saisies, renvoyées au formulaire pour ne rien perdre en cas d'erreur. */
export function formValues(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of formData.entries()) if (typeof value === "string") out[key] = value;
  return out;
}

export function formInput(formData: FormData): Record<string, FormDataEntryValue> {
  return Object.fromEntries(formData);
}

/** Erreurs de validation Zod, champ par champ. */
export function invalid(error: z.ZodError, formData?: FormData): FormState {
  return { fieldErrors: z.flattenError(error).fieldErrors, values: formData ? formValues(formData) : undefined };
}

/** Échec métier : message lisible + valeurs saisies. */
export function failed(message: string, formData?: FormData): FormState {
  return { message, values: formData ? formValues(formData) : undefined };
}

export const isUuid = (id: unknown): id is string => z.uuid().safeParse(id).success;

/** Les soldes, compteurs et listes changent partout : on invalide toute l'application. */
export function refreshApp() {
  revalidatePath("/", "layout");
}
