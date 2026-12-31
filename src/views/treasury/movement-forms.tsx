"use client";

import { useActionState, useState } from "react";
import { ArrowDownLeft, ArrowLeftRight, Building, Handshake } from "lucide-react";
import { AmountField, Field, FormMessage, SelectField, SubmitButton, TextareaField, type Option, RequiredNote } from "@/views/forms/fields";
import { recordIncome, recordTransfer } from "@/server/controllers/movement.actions";
import type { CurrencyCode } from "@/shared/types/database.types";
import type { FormState } from "@/shared/validation/auth";
import type { AccountOption } from "./expense-form";
import { PaymentDetailsFields } from "./payment-fields";

const FLOW_CHOICES = [
  { value: "external", label: "Externe", hint: "Paiement d’un client", icon: Handshake },
  { value: "internal", label: "Interne", hint: "Apport, remboursement, mouvement de l’entreprise", icon: Building },
] as const;

const SYMBOL: Record<CurrencyCode, string> = { MGA: "Ar", EUR: "€", USD: "$" };

/** Entrée d'argent (encaissement, apport, remboursement reçu) : enregistrée comme approuvée. */
export function IncomeForm({ accounts, categories, today }: { accounts: AccountOption[]; categories: Option[]; today: string }) {
  const [state, action] = useActionState<FormState, FormData>(recordIncome, {});
  const v = state.values ?? {};
  const [accountId, setAccountId] = useState(v.account_id ?? "");
  const selected = accounts.find((a) => a.value === accountId);
  const currency = selected?.currency ?? "MGA";
  const [flow, setFlow] = useState(v.flow ?? "external");
  const [receivedOn, setReceivedOn] = useState(v.transaction_date ?? today);
  return (
    <form action={action} className="grid max-w-3xl gap-6" noValidate>
      <FormMessage message={state.message} ok={state.ok} />
      <RequiredNote />

      <fieldset className="grid gap-3">
        <legend className="type-label mb-2">
          Origine de l&apos;entrée
          <span aria-hidden className="ml-0.5 text-negative">
            *
          </span>
        </legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {FLOW_CHOICES.map((c) => (
            <label
              key={c.value}
              className="flex min-h-16 cursor-pointer items-center gap-3 rounded-lg border bg-card px-4 py-3 transition-colors hover:border-brand has-checked:border-brand has-checked:bg-background has-checked:ring-1 has-checked:ring-brand has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
            >
              <input
                type="radio"
                name="flow"
                value={c.value}
                checked={flow === c.value}
                onChange={() => setFlow(c.value)}
                className="sr-only"
              />
              <c.icon aria-hidden className="size-5 shrink-0 text-brand" />
              <span className="grid">
                <span className="font-medium text-foreground">{c.label}</span>
                <span className="type-small text-muted-foreground">{c.hint}</span>
              </span>
            </label>
          ))}
        </div>
        {state.fieldErrors?.flow && <p className="type-small text-negative">{state.fieldErrors.flow[0]}</p>}
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-2">
        <AmountField
          name="amount"
          required
          label="Montant"
          currency={SYMBOL[currency]}
          defaultValue={v.amount}
          errors={state.fieldErrors?.amount}
        />
        <Field
          name="transaction_date"
          required
          label="Date d'encaissement"
          type="date"
          max={today}
          defaultValue={v.transaction_date ?? today}
          onChange={(e) => setReceivedOn(e.target.value)}
          errors={state.fieldErrors?.transaction_date}
        />
        <SelectField
          name="account_id"
          required
          label="Compte crédité"
          placeholder="Choisir…"
          options={accounts}
          value={accountId}
          onChange={(e) => setAccountId(e.target.value)}
          errors={state.fieldErrors?.account_id}
        />
        <SelectField
          name="category_id"
          required
          label="Catégorie"
          placeholder="Choisir…"
          options={categories}
          defaultValue={v.category_id ?? ""}
          errors={state.fieldErrors?.category_id}
        />
      </div>
      <PaymentDetailsFields accountType={selected?.kind} values={v} errors={state.fieldErrors} receivedOn={receivedOn} />
      <TextareaField
        name="notes"
        label="Libellé (facultatif)"
        rows={3}
        placeholder="Ex. : règlement client Société X, facture FAC-2026-0003"
        defaultValue={v.notes}
        errors={state.fieldErrors?.notes}
      />
      <div className="border-t pt-6">
        <SubmitButton pendingLabel="Enregistrement…">
          <ArrowDownLeft aria-hidden data-icon="inline-start" />
          Enregistrer l&apos;entrée
        </SubmitButton>
      </div>
    </form>
  );
}

/** Virement interne : débit du compte source et crédit du compte cible, de même devise. */
export function TransferForm({ accounts, today }: { accounts: AccountOption[]; today: string }) {
  const [state, action] = useActionState<FormState, FormData>(recordTransfer, {});
  const v = state.values ?? {};
  const [sourceId, setSourceId] = useState(v.account_id ?? "");
  const source = accounts.find((a) => a.value === sourceId);
  // Seuls les comptes de même devise que la source sont proposés comme cible.
  const targets = accounts.filter((a) => a.value !== sourceId && (!source || a.currency === source.currency));
  return (
    <form action={action} className="grid max-w-3xl gap-6" noValidate>
      <FormMessage message={state.message} ok={state.ok} />
      <RequiredNote />
      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField
          name="account_id"
          required
          label="Depuis le compte"
          placeholder="Choisir…"
          options={accounts}
          value={sourceId}
          onChange={(e) => setSourceId(e.target.value)}
          errors={state.fieldErrors?.account_id}
        />
        <SelectField
          key={sourceId}
          name="target_account_id"
          required
          label="Vers le compte"
          placeholder={source ? "Choisir…" : "Choisissez d'abord le compte à débiter"}
          options={targets}
          defaultValue={v.target_account_id ?? ""}
          disabled={!source}
          errors={state.fieldErrors?.target_account_id}
          hint="Même devise que le compte débité."
        />
        <AmountField
          name="amount"
          required
          label="Montant"
          currency={SYMBOL[source?.currency ?? "MGA"]}
          defaultValue={v.amount}
          errors={state.fieldErrors?.amount}
        />
        <Field
          name="transaction_date"
          required
          label="Date du virement"
          type="date"
          max={today}
          defaultValue={v.transaction_date ?? today}
          errors={state.fieldErrors?.transaction_date}
        />
      </div>
      <TextareaField
        name="notes"
        label="Libellé (facultatif)"
        rows={3}
        placeholder="Ex. : retrait banque vers caisse"
        defaultValue={v.notes}
        errors={state.fieldErrors?.notes}
      />
      <div className="border-t pt-6">
        <SubmitButton pendingLabel="Enregistrement…">
          <ArrowLeftRight aria-hidden data-icon="inline-start" />
          Enregistrer le virement
        </SubmitButton>
      </div>
    </form>
  );
}
