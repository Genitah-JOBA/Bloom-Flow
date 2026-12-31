"use client";

import Link from "next/link";
import { useActionState, useState, type ReactNode } from "react";
import { Ban, Banknote, FileOutput, Pencil, Send, ThumbsDown, ThumbsUp, Trash2 } from "lucide-react";
import { Field, FormMessage, SelectField, SubmitButton, type Option, RequiredNote } from "@/views/forms/fields";
import { Button } from "@/views/ui/button";
import type { AccountOption } from "@/views/treasury/expense-form";
import { PaymentDetailsFields } from "@/views/treasury/payment-fields";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/views/ui/dialog";
import { convertQuoteAction, deleteDraftAction, recordPaymentAction, transitionAction } from "@/server/controllers/invoice.actions";
import type { FormState } from "@/shared/validation/auth";

/** Bouton qui ouvre une confirmation, puis envoie une Server Action. */
function ConfirmAction({
  trigger,
  title,
  description,
  confirmLabel,
  pendingLabel,
  action,
  fields,
  destructive = false,
  variant = "outline",
}: {
  trigger: ReactNode;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  pendingLabel: string;
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  fields: Record<string, string>;
  destructive?: boolean;
  variant?: "default" | "outline";
}) {
  const [state, formAction] = useActionState<FormState, FormData>(action, {});
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant={variant} size="lg">
          {trigger}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form action={formAction} className="grid gap-4">
          {Object.entries(fields).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <FormMessage message={state.message} />
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Retour
              </Button>
            </DialogClose>
            <SubmitButton variant={destructive ? "destructive" : "default"} size="default" pendingLabel={pendingLabel}>
              {confirmLabel}
            </SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Encaissement : compte crédité (même devise), date de règlement, catégorie. */
function PaymentDialog({
  id,
  number,
  amountLabel,
  accounts,
  categories,
  defaultCategory,
  today,
  issueDate,
}: {
  id: string;
  number: string;
  amountLabel: string;
  accounts: AccountOption[];
  categories: Option[];
  defaultCategory?: string;
  today: string;
  issueDate: string;
}) {
  const [state, action] = useActionState<FormState, FormData>(recordPaymentAction, {});
  const [open, setOpen] = useState(false);
  const v = state.values ?? {};
  const [accountId, setAccountId] = useState(v.account_id ?? (accounts.length === 1 ? accounts[0]!.value : ""));
  const [receivedOn, setReceivedOn] = useState(v.payment_date ?? today);
  const selected = accounts.find((a) => a.value === accountId);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="lg">
          <Banknote aria-hidden />
          Enregistrer le paiement
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Paiement de {number}</DialogTitle>
          <DialogDescription>
            Une entrée validée de {amountLabel} sera créée sur le compte choisi, et la facture passera à « Payée ».
          </DialogDescription>
        </DialogHeader>
        {accounts.length === 0 ? (
          <p className="type-small rounded-md bg-negative-bg px-3 py-2.5 text-negative">
            Aucun compte actif dans la devise de la facture. Créez-en un dans « Comptes et catégories ».
          </p>
        ) : (
          <form action={action} className="grid gap-4" noValidate>
            <input type="hidden" name="id" value={id} />
            <FormMessage message={state.message} />
            <RequiredNote />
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
            <Field
              name="payment_date"
              required
              label="Date de règlement"
              type="date"
              min={issueDate}
              max={today}
              defaultValue={v.payment_date ?? today}
              onChange={(e) => setReceivedOn(e.target.value)}
              errors={state.fieldErrors?.payment_date}
            />
            <PaymentDetailsFields
              accountType={selected?.kind}
              values={v}
              errors={state.fieldErrors}
              receivedOn={receivedOn}
              idPrefix={`pay-${id}-`}
            />
            <SelectField
              name="category_id"
              required
              label="Catégorie"
              placeholder="Choisir…"
              options={categories}
              defaultValue={v.category_id ?? defaultCategory ?? ""}
              errors={state.fieldErrors?.category_id}
            />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  Annuler
                </Button>
              </DialogClose>
              <SubmitButton size="default" pendingLabel="Enregistrement…">
                Enregistrer le paiement
              </SubmitButton>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export type DocumentActionsProps = {
  id: string;
  type: "quote" | "invoice";
  status: "draft" | "sent" | "accepted" | "declined" | "paid" | "overdue" | "cancelled";
  number: string | null;
  converted: boolean;
  amountLabel: string;
  accounts: AccountOption[];
  categories: Option[];
  defaultCategory?: string;
  today: string;
  issueDate: string;
};

/** Actions possibles selon le type et le statut (la base revérifie chaque transition). */
export function DocumentActions(p: DocumentActionsProps) {
  const isQuote = p.type === "quote";
  const the = isQuote ? "le devis" : "la facture";
  const label = p.number ?? (isQuote ? "ce devis" : "cette facture");

  if (p.status === "draft") {
    return (
      <div className="flex flex-wrap gap-3">
        <ConfirmAction
          variant="default"
          trigger={
            <>
              <Send aria-hidden />
              Émettre
            </>
          }
          title={`Émettre ${the} ?`}
          description={`Il reçoit son numéro définitif et la date du jour. Il ne sera plus modifiable.`}
          confirmLabel={`Émettre ${the}`}
          pendingLabel="Émission…"
          action={transitionAction}
          fields={{ id: p.id, transition: "issue" }}
        />
        <Button asChild variant="outline" size="lg">
          <Link href={`/factures/${p.id}/modifier`}>
            <Pencil aria-hidden />
            Modifier
          </Link>
        </Button>
        <ConfirmAction
          trigger={
            <>
              <Trash2 aria-hidden />
              Supprimer
            </>
          }
          title="Supprimer ce brouillon ?"
          description="Le brouillon et ses lignes seront supprimés définitivement. Aucun numéro n'est perdu."
          confirmLabel="Supprimer le brouillon"
          pendingLabel="Suppression…"
          destructive
          action={deleteDraftAction}
          fields={{ id: p.id }}
        />
      </div>
    );
  }

  const cancel = (
    <ConfirmAction
      trigger={
        <>
          <Ban aria-hidden />
          Annuler {the}
        </>
      }
      title={`Annuler ${label} ?`}
      description={`${isQuote ? "Le devis" : "La facture"} reste dans l'historique avec son numéro, marqué${isQuote ? "" : "e"} « Annulé${isQuote ? "" : "e"} ». Cette action est définitive.`}
      confirmLabel={`Annuler ${the}`}
      pendingLabel="Annulation…"
      destructive
      action={transitionAction}
      fields={{ id: p.id, transition: "cancel" }}
    />
  );

  if (isQuote && p.status === "sent") {
    return (
      <div className="flex flex-wrap gap-3">
        <ConfirmAction
          variant="default"
          trigger={
            <>
              <ThumbsUp aria-hidden />
              Le client accepte
            </>
          }
          title={`Marquer ${label} comme accepté ?`}
          description="Vous pourrez ensuite le convertir en facture en un clic."
          confirmLabel="Marquer comme accepté"
          pendingLabel="Enregistrement…"
          action={transitionAction}
          fields={{ id: p.id, transition: "accept" }}
        />
        <ConfirmAction
          trigger={
            <>
              <ThumbsDown aria-hidden />
              Le client refuse
            </>
          }
          title={`Marquer ${label} comme refusé ?`}
          description="Le devis sera figé. Cette action est définitive."
          confirmLabel="Marquer comme refusé"
          pendingLabel="Enregistrement…"
          destructive
          action={transitionAction}
          fields={{ id: p.id, transition: "decline" }}
        />
        {cancel}
      </div>
    );
  }

  if (isQuote && p.status === "accepted" && !p.converted) {
    return (
      <div className="flex flex-wrap gap-3">
        <ConfirmAction
          variant="default"
          trigger={
            <>
              <FileOutput aria-hidden />
              Convertir en facture
            </>
          }
          title={`Convertir ${label} en facture ?`}
          description="Une facture brouillon est créée avec le même client et les mêmes lignes. Vous pourrez la vérifier avant de l'émettre."
          confirmLabel="Créer la facture"
          pendingLabel="Conversion…"
          action={convertQuoteAction}
          fields={{ id: p.id }}
        />
        {cancel}
      </div>
    );
  }

  if (!isQuote && (p.status === "sent" || p.status === "overdue")) {
    return (
      <div className="flex flex-wrap gap-3">
        <PaymentDialog
          id={p.id}
          number={label}
          amountLabel={p.amountLabel}
          accounts={p.accounts}
          categories={p.categories}
          defaultCategory={p.defaultCategory}
          today={p.today}
          issueDate={p.issueDate}
        />
        {cancel}
      </div>
    );
  }

  return null;
}
