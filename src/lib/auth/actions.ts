"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  forgotPasswordSchema,
  newPasswordSchema,
  signInSchema,
  type FormState,
} from "@/lib/validation/auth";

const NOT_CONFIGURED: FormState = {
  message: "Supabase n'est pas encore configuré : renseignez .env.local (voir le README).",
};

function invalid(error: z.ZodError, values?: Record<string, string>): FormState {
  return { fieldErrors: z.flattenError(error).fieldErrors, values };
}

/** URL publique de l'application, pour les liens envoyés par email. */
async function siteUrl(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;

  const email = String(formData.get("email") ?? "");
  const parsed = signInSchema.safeParse({ email, password: formData.get("password") });
  if (!parsed.success) return invalid(parsed.error, { email });

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    const unreachable = !error.status || error.status >= 500;
    const message = unreachable
      ? "Le service de connexion est injoignable. Vérifiez votre connexion internet et réessayez."
      : error.code === "email_not_confirmed"
        ? "Votre adresse email n'est pas encore confirmée : ouvrez le lien reçu par email."
        : error.status === 429
          ? "Trop de tentatives. Patientez quelques minutes avant de réessayer."
          : "Email ou mot de passe incorrect.";
    return { message, values: { email } };
  }

  redirect("/");
}

export async function signOut(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/connexion");
}

export async function requestPasswordReset(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;

  const email = String(formData.get("email") ?? "");
  const parsed = forgotPasswordSchema.safeParse({ email });
  if (!parsed.success) return invalid(parsed.error, { email });

  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${await siteUrl()}/auth/confirm?next=/mot-de-passe`,
  });

  // Même réponse que l'adresse existe ou non : on ne révèle pas qui a un compte.
  return {
    ok: true,
    message: "Si cette adresse correspond à un compte BloomFlow, un lien de réinitialisation vient d'être envoyé.",
  };
}

export async function updatePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;

  const parsed = newPasswordSchema.safeParse({
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return {
      message:
        error.code === "same_password"
          ? "Choisissez un mot de passe différent de l'actuel."
          : error.code === "weak_password"
            ? "Ce mot de passe est trop faible : allongez-le ou variez les caractères."
            : "Le mot de passe n'a pas pu être enregistré. Le lien a peut-être expiré : recommencez la procédure.",
    };
  }

  redirect("/");
}
