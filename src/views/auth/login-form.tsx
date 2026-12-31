"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { LockKeyhole, LogIn, Mail } from "lucide-react";
import { signIn } from "@/server/controllers/auth.actions";
import type { FormState } from "@/shared/validation/auth";
import { AuthField, FormMessage, SubmitButton } from "./form-parts";

export function LoginForm() {
  const [state, action] = useActionState<FormState, FormData>(signIn, {});
  const invalidLink = useSearchParams().get("lien") === "invalide";

  return (
    <form action={action} className="grid gap-5" noValidate>
      {invalidLink && !state.message && (
        <FormMessage message="Ce lien n'est plus valide ou a déjà servi. Demandez-en un nouveau." />
      )}
      <FormMessage message={state.message} ok={state.ok} />
      <AuthField
        name="email"
        label="Adresse email"
        icon={Mail}
        type="email"
        autoComplete="email"
        inputMode="email"
        placeholder="prenom@exemple.com"
        required
        defaultValue={state.values?.email}
        errors={state.fieldErrors?.email}
      />
      <AuthField
        name="password"
        label="Mot de passe"
        icon={LockKeyhole}
        type="password"
        autoComplete="current-password"
        required
        errors={state.fieldErrors?.password}
        aside={
          <Link
            href="/mot-de-passe-oublie"
            className="text-[0.9375rem] font-medium text-brand underline-offset-4 hover:underline"
          >
            Mot de passe oublié ?
          </Link>
        }
      />
      <SubmitButton pendingLabel="Connexion…" className="mt-2">
        <LogIn aria-hidden data-icon="inline-start" />
        Se connecter
      </SubmitButton>
    </form>
  );
}
