"use client";

import { useActionState } from "react";
import { Check, LockKeyhole } from "lucide-react";
import { updatePassword } from "@/server/controllers/auth.actions";
import { PASSWORD_MIN_LENGTH, type FormState } from "@/shared/validation/auth";
import { AuthField, FormMessage, SubmitButton } from "./form-parts";

export function NewPasswordForm() {
  const [state, action] = useActionState<FormState, FormData>(updatePassword, {});
  return (
    <form action={action} className="grid gap-5" noValidate>
      <FormMessage message={state.message} ok={state.ok} />
      <AuthField
        name="password"
        label="Nouveau mot de passe"
        icon={LockKeyhole}
        type="password"
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN_LENGTH}
        hint={`Au moins ${PASSWORD_MIN_LENGTH} caractères.`}
        errors={state.fieldErrors?.password}
      />
      <AuthField
        name="confirm"
        label="Confirmez le mot de passe"
        icon={LockKeyhole}
        type="password"
        autoComplete="new-password"
        required
        errors={state.fieldErrors?.confirm}
      />
      <SubmitButton pendingLabel="Enregistrement…" className="mt-2">
        <Check aria-hidden data-icon="inline-start" />
        Enregistrer le mot de passe
      </SubmitButton>
    </form>
  );
}
