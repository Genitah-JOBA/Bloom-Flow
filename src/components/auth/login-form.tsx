"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { signIn } from "@/lib/auth/actions";
import type { FormState } from "@/lib/validation/auth";
import { Field, FormMessage, SubmitButton } from "./form-parts";

export function LoginForm() {
  const [state, action] = useActionState<FormState, FormData>(signIn, {});
  const invalidLink = useSearchParams().get("lien") === "invalide";

  return (
    <form action={action} className="grid gap-5" noValidate>
      {invalidLink && !state.message && (
        <FormMessage message="Ce lien n'est plus valide ou a déjà servi. Demandez-en un nouveau." />
      )}
      <FormMessage message={state.message} ok={state.ok} />
      <Field
        name="email"
        label="Adresse email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.values?.email}
        errors={state.fieldErrors?.email}
      />
      <Field
        name="password"
        label="Mot de passe"
        type="password"
        autoComplete="current-password"
        required
        errors={state.fieldErrors?.password}
      />
      <SubmitButton pendingLabel="Connexion…">Se connecter</SubmitButton>
      <Link href="/mot-de-passe-oublie" className="type-small justify-self-center text-brand underline-offset-4 hover:underline">
        Mot de passe oublié ?
      </Link>
    </form>
  );
}
