"use client";

import { Building2, Smartphone } from "lucide-react";
import type { AccountType } from "@/shared/types/database.types";
import { Field } from "@/views/forms/fields";

type Errors = Record<string, string[] | undefined> | undefined;

/**
 * Détails d'un paiement reçu, selon le compte crédité :
 * - Mobile Money : nom et numéro de l'émetteur, date de l'envoi ;
 * - Banque : nom de la banque, nom de l'émetteur, numéro de compte (facultatif), date de l'envoi ;
 * - Caisse : rien à saisir.
 */
export function PaymentDetailsFields({
  accountType,
  values = {},
  errors,
  receivedOn,
  idPrefix = "",
}: {
  accountType: AccountType | undefined;
  values?: Record<string, string>;
  errors: Errors;
  /** Date d'encaissement : l'envoi ne peut pas être postérieur. */
  receivedOn?: string;
  idPrefix?: string;
}) {
  if (accountType !== "mobile_money" && accountType !== "bank") return null;
  const bank = accountType === "bank";
  const Icon = bank ? Building2 : Smartphone;
  const id = (n: string) => `${idPrefix}${n}`;

  return (
    <fieldset className="grid gap-4 rounded-lg border bg-card p-4 sm:p-5">
      <legend className="flex items-center gap-2 px-1 font-heading text-base font-semibold text-heading">
        <Icon aria-hidden className="size-4 text-brand" />
        {bank ? "Paiement par banque" : "Paiement Mobile Money"}
      </legend>
      <div className="grid gap-4 sm:grid-cols-2">
        {bank && (
          <Field
            id={id("payer_bank")}
            name="payer_bank"
            required
            label="Nom de la banque"
            placeholder="Ex. : BOA, BNI, BFV-SG"
            autoComplete="off"
            defaultValue={values.payer_bank}
            errors={errors?.payer_bank}
          />
        )}
        <Field
          id={id("payer_name")}
          name="payer_name"
          required
          label="Nom de l'émetteur"
          placeholder={bank ? "Titulaire du compte émetteur" : "Nom affiché sur l'envoi"}
          autoComplete="off"
          defaultValue={values.payer_name}
          errors={errors?.payer_name}
        />
        {bank ? (
          <Field
            id={id("payer_account")}
            name="payer_account"
            label="Numéro de compte de l'émetteur (facultatif)"
            inputMode="numeric"
            autoComplete="off"
            defaultValue={values.payer_account}
            errors={errors?.payer_account}
          />
        ) : (
          <Field
            id={id("payer_phone")}
            name="payer_phone"
            required
            label="Numéro de l'émetteur"
            type="tel"
            inputMode="tel"
            placeholder="Ex. : 034 12 345 67"
            autoComplete="off"
            defaultValue={values.payer_phone}
            errors={errors?.payer_phone}
          />
        )}
        <Field
          id={id("sent_on")}
          name="sent_on"
          required
          label="Date de l'envoi"
          type="date"
          max={receivedOn}
          defaultValue={values.sent_on}
          errors={errors?.sent_on}
        />
      </div>
    </fieldset>
  );
}
