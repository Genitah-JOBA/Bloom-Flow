"use client";

import { useActionState } from "react";
import { updatePassword } from "@/lib/auth/actions";
import { PASSWORD_MIN_LENGTH, type FormState } from "@/lib/validation/auth";
import { Field, FormMessage, SubmitButton } from "./form-parts";

export function NewPasswordForm() {
  const [state, action] = useActionState<FormState, FormData>(updatePassword, {});
  return (
    <form action={action} className="grid gap-5" noValidate>
      <FormMessage message={state.message} ok={state.ok} />
      <Field
        name="password"
        label="Nouveau mot de passe"
        type="password"
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN_LENGTH}
        hint={`Au moins ${PASSWORD_MIN_LENGTH} caractères.`}
        errors={state.fieldErrors?.password}
      />
      <Field
        name="confirm"
        label="Confirmez le mot de passe"
        type="password"
        autoComplete="new-password"
        required
        errors={state.fieldErrors?.confirm}
      />
      <SubmitButton pendingLabel="Enregistrement…">Enregistrer le mot de passe</SubmitButton>
    </form>
  );
}
