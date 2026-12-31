"use client";

import { useActionState, useState } from "react";
import { Save, Send } from "lucide-react";
import { AmountField, Field, FormMessage, SelectField, SubmitButton, TextareaField, type Option, RequiredNote } from "@/views/forms/fields";
import { ReceiptUpload } from "@/views/forms/receipt-upload";
import { saveExpense } from "@/server/controllers/expense.actions";
import type { AccountType, CurrencyCode } from "@/shared/types/database.types";
import type { FormState } from "@/shared/validation/auth";

export type AccountOption = Option & { currency: CurrencyCode; kind: AccountType };

const SYMBOL: Record<CurrencyCode, string> = { MGA: "Ar", EUR: "€", USD: "$" };

/** Formulaire de demande de dépense : création ou modification d'un brouillon. */
export function ExpenseForm({
  userId,
  accounts,
  categories,
  today,
  initial,
}: {
  userId: string;
  accounts: AccountOption[];
  categories: Option[];
  today: string;
  initial?: {
    id: string;
    account_id: string;
    category_id: string | null;
    amount: number;
    transaction_date: string;
    notes: string | null;
    receipt_path: string | null;
  };
}) {
  const [state, action] = useActionState<FormState, FormData>(saveExpense, {});
  const v = state.values ?? {};
  const [accountId, setAccountId] = useState(v.account_id ?? initial?.account_id ?? "");
  const currency = accounts.find((a) => a.value === accountId)?.currency ?? "MGA";

  return (
    <form action={action} className="grid max-w-3xl gap-6" noValidate>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <FormMessage message={state.message} ok={state.ok} />
      <RequiredNote />

      <div className="grid gap-5 sm:grid-cols-2">
        <AmountField
          name="amount"
          required
          label="Montant"
          currency={SYMBOL[currency]}
          defaultValue={v.amount ?? (initial ? String(initial.amount).replace(".", ",") : "")}
          errors={state.fieldErrors?.amount}
        />
        <Field
          name="transaction_date"
          required
          label="Date de la dépense"
          type="date"
          max={today}
          defaultValue={v.transaction_date ?? initial?.transaction_date ?? today}
          errors={state.fieldErrors?.transaction_date}
        />
        <SelectField
          name="category_id"
          required
          label="Catégorie"
          placeholder="Choisir…"
          options={categories}
          defaultValue={v.category_id ?? initial?.category_id ?? ""}
          errors={state.fieldErrors?.category_id}
        />
        <SelectField
          name="account_id"
          required
          label="Compte imputé"
          placeholder="Choisir…"
          options={accounts}
          value={accountId}
          onChange={(e) => setAccountId(e.target.value)}
          errors={state.fieldErrors?.account_id}
          hint="Le compte qui sera débité après validation."
        />
      </div>

      <TextareaField
        name="notes"
        required
        label="Motif détaillé"
        rows={4}
        placeholder="Ex. : achat de 10 ramettes de papier pour l'atelier"
        defaultValue={v.notes ?? initial?.notes ?? ""}
        errors={state.fieldErrors?.notes}
      />

      <ReceiptUpload
        userId={userId}
        defaultPath={v.receipt_path || initial?.receipt_path}
        errors={state.fieldErrors?.receipt_path}
        label="Pièce justificative (facultative à ce stade)"
        hint="Si l'achat est déjà fait, joignez le reçu maintenant. Sinon, vous le joindrez après la validation, une fois l'achat effectué. JPG, PNG ou PDF, 5 Mo au maximum."
      />

      <div className="flex flex-wrap gap-3 border-t pt-6">
        <SubmitButton name="intent" value="submit" pendingLabel="Envoi…">
          <Send aria-hidden data-icon="inline-start" />
          Soumettre pour validation
        </SubmitButton>
        <SubmitButton name="intent" value="draft" variant="outline" pendingLabel="Enregistrement…">
          <Save aria-hidden data-icon="inline-start" />
          Enregistrer le brouillon
        </SubmitButton>
      </div>
      <p className="type-small -mt-3 text-muted-foreground">
        Une fois soumise, la demande est verrouillée jusqu&apos;à la décision du Directeur financier.
      </p>
    </form>
  );
}
