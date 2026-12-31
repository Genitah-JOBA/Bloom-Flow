"use client";

import { useActionState } from "react";
import { Lock, Save } from "lucide-react";
import { updateMyProfileAction } from "@/server/controllers/profile.actions";
import type { ProfileDetails } from "@/shared/types/domain";
import type { FormState } from "@/shared/validation/auth";
import { Field, FormMessage, RequiredNote, SubmitButton, TextareaField } from "@/views/forms/fields";

/** Fiche personnelle : nom, prénom, CIN ou passeport, téléphone, adresse ; email en lecture seule. */
export function ProfileForm({ details, email }: { details: ProfileDetails; email: string }) {
  const [state, action] = useActionState<FormState, FormData>(updateMyProfileAction, {});
  const v: Record<string, string | null | undefined> = state.ok || !state.values ? details : state.values;
  const e = state.fieldErrors ?? {};
  const s = (k: string) => v[k] ?? "";

  return (
    <form action={action} className="grid max-w-3xl gap-8" noValidate>
      <FormMessage message={state.message} ok={state.ok} />
      <RequiredNote />

      <fieldset className="grid gap-5">
        <legend className="type-h3 mb-4">Identité</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field name="last_name" required label="Nom" autoComplete="family-name" defaultValue={s("last_name")} errors={e.last_name} />
          <Field
            name="first_name"
            label="Prénom (facultatif)"
            autoComplete="given-name"
            defaultValue={s("first_name")}
            errors={e.first_name}
          />
        </div>
        <Field
          name="id_document"
          required
          label="CIN ou passeport"
          defaultValue={s("id_document")}
          errors={e.id_document}
          hint="Numéro de carte d'identité nationale ou de passeport. Visible uniquement par vous et le Directeur financier."
          className="sm:max-w-sm"
        />
      </fieldset>

      <fieldset className="grid gap-5">
        <legend className="type-h3 mb-4">Coordonnées</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            name="phone"
            required
            label="Téléphone"
            type="tel"
            autoComplete="tel"
            placeholder="+261 34 00 000 00"
            defaultValue={s("phone")}
            errors={e.phone}
          />
          <div className="grid content-start gap-2">
            <span className="text-sm font-medium">Email</span>
            <p className="flex h-10 items-center gap-2 rounded-md border border-dashed px-3 text-sm text-muted-foreground">
              <Lock aria-hidden className="size-4 shrink-0" />
              <span className="truncate">{email}</span>
            </p>
            <p className="type-small text-muted-foreground">
              C&apos;est votre identifiant de connexion : pour le changer, adressez-vous au Directeur financier.
            </p>
          </div>
        </div>
        <TextareaField
          name="address"
          required
          label="Adresse complète"
          rows={3}
          autoComplete="street-address"
          placeholder="Lot, rue, quartier, code postal, ville"
          defaultValue={s("address")}
          errors={e.address}
        />
      </fieldset>

      <div className="border-t pt-6">
        <SubmitButton pendingLabel="Enregistrement…">
          <Save aria-hidden data-icon="inline-start" />
          Enregistrer mon profil
        </SubmitButton>
      </div>
    </form>
  );
}
