"use client";

import { useActionState, useState } from "react";
import { ArrowDownLeft, ArrowLeftRight } from "lucide-react";
import { AmountField, Field, FormMessage, SelectField, SubmitButton, TextareaField, type Option, RequiredNote } from "@/views/forms/fields";
import { recordIncome, recordTransfer } from "@/server/controllers/movement.actions";
import type { CurrencyCode } from "@/shared/types/database.types";
import type { FormState } from "@/shared/validation/auth";
import type { AccountOption } from "./expense-form";

const SYMBOL: Record<CurrencyCode, string> = { MGA: "Ar", EUR: "€", USD: "$" };

/** Entrée d'argent (encaissement, apport, remboursement reçu) : enregistrée comme approuvée. */
export function IncomeForm({ accounts, categories, today }: { accounts: AccountOption[]; categories: Option[]; today: string }) {
  const [state, action] = useActionState<FormState, FormData>(recordIncome, {});
  const v = state.values ?? {};
  const [accountId, setAccountId] = useState(v.account_id ?? "");
  const currency = accounts.find((a) => a.value === accountId)?.currency ?? "MGA";
  return (
    <form action={action} className="grid max-w-3xl gap-6" noValidate>
      <FormMessage message={state.message} ok={state.ok} />
      <RequiredNote />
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
