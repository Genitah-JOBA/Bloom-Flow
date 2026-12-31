"use client";

import { useActionState } from "react";
import { Save } from "lucide-react";
import { Field, FormMessage, SubmitButton, TextareaField, RequiredNote } from "@/views/forms/fields";
import { updateCompanyAction } from "@/server/controllers/company.actions";
import type { CompanySettings } from "@/shared/types/domain";
import type { FormState } from "@/shared/validation/auth";

/** Mentions légales d'Oddity in Bloom, reprises sur chaque devis et facture. */
export function CompanyForm({ company }: { company: CompanySettings }) {
  const [state, action] = useActionState<FormState, FormData>(updateCompanyAction, {});
  const v: Record<string, string | number | boolean | null | undefined> = state.ok ? company : (state.values ?? company);
  const e = state.fieldErrors ?? {};
  const s = (k: string) => (v[k] === null || v[k] === undefined ? "" : String(v[k]).replace(".", k === "default_tax_rate" ? "," : "."));

  return (
    <form action={action} className="grid max-w-3xl gap-10" noValidate>
      <FormMessage message={state.message} ok={state.ok} />
      <RequiredNote />

      <fieldset className="grid gap-5">
        <legend className="type-h3 mb-4">Identité et coordonnées</legend>
        <Field name="legal_name" required label="Raison sociale" defaultValue={s("legal_name")} errors={e.legal_name} />
        <TextareaField name="address" label="Adresse" rows={3} defaultValue={s("address")} errors={e.address} />
        <div className="grid gap-5 sm:grid-cols-3">
          <Field name="phone" label="Téléphone" type="tel" defaultValue={s("phone")} errors={e.phone} />
          <Field name="email" label="Email" type="email" defaultValue={s("email")} errors={e.email} />
          <Field name="website" label="Site web" defaultValue={s("website")} errors={e.website} />
        </div>
      </fieldset>

      <fieldset className="grid gap-5">
        <legend className="type-h3 mb-4">Identifiants fiscaux</legend>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field name="nif" label="NIF" defaultValue={s("nif")} errors={e.nif} />
          <Field name="stat" label="STAT" defaultValue={s("stat")} errors={e.stat} />
          <Field name="rcs" label="RCS" defaultValue={s("rcs")} errors={e.rcs} />
        </div>
      </fieldset>

      <fieldset className="grid gap-5">
        <legend className="type-h3 mb-4">Règlement</legend>
        <TextareaField
          name="bank_details"
          label="Coordonnées bancaires"
          rows={3}
          placeholder="Banque, titulaire, RIB ou IBAN"
          defaultValue={s("bank_details")}
          errors={e.bank_details}
        />
        <TextareaField
          name="mobile_money"
          label="Mobile Money"
          rows={2}
          placeholder="Ex. : MVola 034 00 000 00 (Oddity in Bloom)"
          defaultValue={s("mobile_money")}
          errors={e.mobile_money}
        />
        <TextareaField
          name="invoice_footer"
          label="Mentions en pied de document"
          rows={3}
          placeholder="Ex. : Paiement à réception. Tout retard entraîne des pénalités."
          defaultValue={s("invoice_footer")}
          errors={e.invoice_footer}
          hint="Conditions de paiement, pénalités de retard, mention « TVA non applicable » le cas échéant."
        />
      </fieldset>

      <fieldset className="grid gap-5">
        <legend className="type-h3 mb-4">Valeurs par défaut</legend>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field
            name="default_tax_rate"
            required
            label="Taux de TVA (%)"
            inputMode="decimal"
            defaultValue={s("default_tax_rate")}
            errors={e.default_tax_rate}
          />
          <Field
            name="payment_terms_days"
            required
            label="Délai de paiement (jours)"
            inputMode="numeric"
            defaultValue={s("payment_terms_days")}
            errors={e.payment_terms_days}
          />
          <Field
            name="quote_validity_days"
            required
            label="Validité des devis (jours)"
            inputMode="numeric"
            defaultValue={s("quote_validity_days")}
            errors={e.quote_validity_days}
          />
        </div>
      </fieldset>

      <fieldset className="grid gap-5">
        <legend className="type-h3 mb-1">Taux de change (tableau de bord)</legend>
        <p className="type-small -mt-1 mb-2 text-muted-foreground">
          Servent uniquement à consolider les comptes en euros et en dollars dans le solde total en Ariary du tableau de bord. Laissez vide
          si vous n&apos;avez pas de compte dans cette devise.
        </p>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field
            name="eur_rate"
            label="1 EUR = … MGA"
            inputMode="decimal"
            placeholder="Ex. : 5 000"
            defaultValue={s("eur_rate")}
            errors={e.eur_rate}
          />
          <Field
            name="usd_rate"
            label="1 USD = … MGA"
            inputMode="decimal"
            placeholder="Ex. : 4 600"
            defaultValue={s("usd_rate")}
            errors={e.usd_rate}
          />
        </div>
      </fieldset>

      <div className="border-t pt-6">
        <SubmitButton pendingLabel="Enregistrement…">
          <Save aria-hidden data-icon="inline-start" />
          Enregistrer les mentions
        </SubmitButton>
      </div>
    </form>
  );
}
