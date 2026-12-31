"use client";

import { useActionState } from "react";
import { Paperclip } from "lucide-react";
import { FormMessage, SubmitButton } from "@/views/forms/fields";
import { ReceiptUpload } from "@/views/forms/receipt-upload";
import { attachReceipt } from "@/server/controllers/expense.actions";
import type { FormState } from "@/shared/validation/auth";

/** Ajout du reçu sur une dépense validée, une fois l'achat effectué. */
export function AttachReceiptForm({ id, userId }: { id: string; userId: string }) {
  const [state, action] = useActionState<FormState, FormData>(attachReceipt, {});
  return (
    <form action={action} className="grid gap-5 rounded-xl border border-brand/40 bg-card p-5 sm:p-6" noValidate>
      <div>
        <h2 className="type-h3 text-heading">Joindre le reçu</h2>
        <p className="type-body mt-1 text-muted-foreground">
          La dépense est validée et le compte a été débité. Une fois l&apos;achat fait, joignez la photo du reçu ou la
          facture. Le justificatif ne pourra plus être modifié ensuite.
        </p>
      </div>
      <input type="hidden" name="id" value={id} />
      <FormMessage message={state.message} ok={state.ok} />
      <ReceiptUpload userId={userId} errors={state.fieldErrors?.receipt_path} label="Reçu ou facture" />
      <div>
        <SubmitButton pendingLabel="Enregistrement…">
          <Paperclip aria-hidden data-icon="inline-start" />
          Enregistrer le justificatif
        </SubmitButton>
      </div>
    </form>
  );
}
