"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordReset } from "@/lib/auth/actions";
import type { FormState } from "@/lib/validation/auth";
import { Field, FormMessage, SubmitButton } from "./form-parts";

export function ForgotPasswordForm() {
  const [state, action] = useActionState<FormState, FormData>(requestPasswordReset, {});
  return (
    <form action={action} className="grid gap-5" noValidate>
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
      <SubmitButton pendingLabel="Envoi…">Recevoir un lien</SubmitButton>
      <Link href="/connexion" className="type-small justify-self-center text-brand underline-offset-4 hover:underline">
        Retour à la connexion
      </Link>
    </form>
  );
}
