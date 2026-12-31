"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ArrowLeft, Mail, Send } from "lucide-react";
import { requestPasswordReset } from "@/server/controllers/auth.actions";
import type { FormState } from "@/shared/validation/auth";
import { AuthField, FormMessage, SubmitButton } from "./form-parts";

export function ForgotPasswordForm() {
  const [state, action] = useActionState<FormState, FormData>(requestPasswordReset, {});
  return (
    <form action={action} className="grid gap-5" noValidate>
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
      <SubmitButton pendingLabel="Envoi…" className="mt-2">
        <Send aria-hidden data-icon="inline-start" />
        Recevoir un lien
      </SubmitButton>
      <Link
        href="/connexion"
        className="text-[0.9375rem] inline-flex min-h-10 items-center gap-1.5 justify-self-center font-medium text-brand underline-offset-4 hover:underline"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Retour à la connexion
      </Link>
    </form>
  );
}
