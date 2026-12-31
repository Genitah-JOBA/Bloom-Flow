"use client";

import { useActionState, useState, useTransition } from "react";
import { Check, LoaderCircle, Trash2, Undo2, X } from "lucide-react";
import { FormMessage, SubmitButton, TextareaField } from "@/views/forms/fields";
import { Button } from "@/views/ui/button";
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
import { approveExpense, rejectExpense } from "@/server/controllers/approval.actions";
import { deleteExpenseDraft } from "@/server/controllers/expense.actions";
import { reverseTransaction } from "@/server/controllers/movement.actions";
import type { FormState } from "@/shared/validation/auth";

/** Appelle une action par identifiant et affiche son résultat. */
function useIdAction(fn: (id: string) => Promise<FormState>) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<FormState>({});
  const run = (id: string) => startTransition(async () => setResult(await fn(id)));
  return { pending, result, run };
}

export function DeleteDraftButton({ id }: { id: string }) {
  const { pending, result, run } = useIdAction(deleteExpenseDraft);
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="lg" variant="destructive">
          <Trash2 aria-hidden />
          Supprimer le brouillon
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Supprimer ce brouillon ?</DialogTitle>
          <DialogDescription>La demande et sa pièce justificative seront supprimées définitivement.</DialogDescription>
        </DialogHeader>
        <FormMessage message={result.message} ok={result.ok} />
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Annuler</Button>
          </DialogClose>
          <Button variant="destructive" onClick={() => run(id)} disabled={pending}>
            {pending && <LoaderCircle aria-hidden className="animate-spin" />}
            Supprimer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Valider / rejeter une demande en attente (Directeur financier). */
export function ApprovalActions({ id, label }: { id: string; label: string }) {
  const approve = useIdAction(approveExpense);
  const [open, setOpen] = useState(false);
  const [rejectState, rejectAction] = useActionState<FormState, FormData>(async (prev, formData) => {
    const result = await rejectExpense(prev, formData);
    if (result.ok) setOpen(false);
    return result;
  }, {});
  const done = approve.result.ok || rejectState.ok;

  if (done) {
    return <FormMessage ok message={approve.result.ok ? approve.result.message : rejectState.message} />;
  }

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => approve.run(id)} disabled={approve.pending} aria-label={`Valider : ${label}`}>
          {approve.pending ? <LoaderCircle aria-hidden className="animate-spin" /> : <Check aria-hidden />}
          Valider
        </Button>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button variant="destructive" aria-label={`Rejeter : ${label}`}>
              <X aria-hidden />
              Rejeter
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Rejeter la demande</DialogTitle>
              <DialogDescription>{label}. Le demandeur verra ce motif ; la trésorerie n&apos;est pas affectée.</DialogDescription>
            </DialogHeader>
            <form action={rejectAction} className="grid gap-4" noValidate>
              <input type="hidden" name="id" value={id} />
              <FormMessage message={rejectState.ok ? undefined : rejectState.message} />
              <TextareaField
                name="rejection_reason"
                label="Motif du rejet"
                rows={3}
                required
                minLength={3}
                maxLength={500}
                placeholder="Ex. : montant trop élevé, demandez un second devis"
                hint="Expliquez pourquoi : le demandeur verra ce motif sur sa demande."
                defaultValue={rejectState.values?.rejection_reason}
                errors={rejectState.fieldErrors?.rejection_reason}
              />
              <DialogFooter>
                <DialogClose asChild>
                  <Button type="button" variant="outline">
                    Annuler
                  </Button>
                </DialogClose>
                <SubmitButton variant="destructive" size="default" pendingLabel="Rejet…">
                  Rejeter la demande
                </SubmitButton>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>
      <FormMessage message={approve.result.ok ? undefined : approve.result.message} />
    </div>
  );
}

/** Contre-passer une transaction approuvée (Directeur financier). */
export function ReverseDialog({ id, summary }: { id: string; summary: string }) {
  const [state, action] = useActionState<FormState, FormData>(reverseTransaction, {});
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="lg">
          <Undo2 aria-hidden />
          Contre-passer
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Contre-passer cette transaction</DialogTitle>
          <DialogDescription>
            {summary}. Une écriture inverse du même montant est enregistrée et annule son effet sur les soldes. L&apos;original reste dans
            le journal.
          </DialogDescription>
        </DialogHeader>
        <form action={action} className="grid gap-4" noValidate>
          <input type="hidden" name="id" value={id} />
          <FormMessage message={state.message} ok={state.ok} />
          <TextareaField
            name="notes"
            required
            label="Raison"
            rows={3}
            defaultValue={state.values?.notes}
            errors={state.fieldErrors?.notes}
          />
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Annuler
              </Button>
            </DialogClose>
            <SubmitButton size="default" pendingLabel="Enregistrement…">
              Contre-passer
            </SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
