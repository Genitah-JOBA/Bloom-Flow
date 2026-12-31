"use client";

import { useActionState, useState } from "react";
import { Building2, Save, Trash2, UserPlus, UserRound } from "lucide-react";
import { Field, FormMessage, SubmitButton, TextareaField, RequiredNote } from "@/views/forms/fields";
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
import { createClientAction, deleteClientAction, updateClientAction } from "@/server/controllers/client.actions";
import type { Client } from "@/shared/types/domain";
import type { ClientKind } from "@/shared/types/database.types";
import type { FormState } from "@/shared/validation/auth";

const KINDS = [
  { value: "company", label: "Entreprise", hint: "Société, association, administration", icon: Building2 },
  { value: "individual", label: "Particulier", hint: "Personne physique", icon: UserRound },
] as const;

/**
 * Fiche client. Une entreprise : raison sociale, contact, NIF, STAT, RCS.
 * Un particulier : nom et prénom, NIF éventuel, CIN. Les champs de l'autre type restent
 * montés (masqués) pour ne rien perdre en changeant d'avis ; le serveur les ignore.
 */
export function ClientForm({ client, next }: { client?: Client; next?: "devis" | "facture" }) {
  const [state, action] = useActionState<FormState, FormData>(client ? updateClientAction : createClientAction, {});
  const v: Record<string, string | null | undefined> = state.values ?? client ?? {};
  const e = state.fieldErrors ?? {};
  const [kind, setKind] = useState<ClientKind>(v.kind === "individual" ? "individual" : "company");
  const company = kind === "company";

  return (
    <form action={action} className="grid max-w-3xl gap-8" noValidate>
      {client && <input type="hidden" name="id" value={client.id} />}
      {next && <input type="hidden" name="next" value={next} />}
      <FormMessage message={state.message} ok={state.ok} />
      <RequiredNote />

      <fieldset className="grid gap-3">
        <legend className="type-h3 mb-4">
          Type de client
          <span aria-hidden className="ml-0.5 text-negative">
            *
          </span>
        </legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {KINDS.map((k) => (
            <label
              key={k.value}
              className="flex min-h-16 cursor-pointer items-center gap-3 rounded-lg border bg-card px-4 py-3 transition-colors hover:border-brand has-checked:border-brand has-checked:bg-background has-checked:ring-1 has-checked:ring-brand has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
            >
              <input
                type="radio"
                name="kind"
                value={k.value}
                checked={kind === k.value}
                onChange={() => setKind(k.value)}
                className="sr-only"
              />
              <k.icon aria-hidden className="size-5 shrink-0 text-brand" />
              <span className="grid">
                <span className="font-medium text-foreground">{k.label}</span>
                <span className="type-small text-muted-foreground">{k.hint}</span>
              </span>
            </label>
          ))}
        </div>
        {e.kind && <p className="type-small text-negative">{e.kind[0]}</p>}
      </fieldset>

      <fieldset className="grid gap-5">
        <legend className="type-h3 mb-4">Identité</legend>
        <Field
          name="name"
          required
          label={company ? "Raison sociale" : "Nom et prénom"}
          autoComplete={company ? "organization" : "name"}
          defaultValue={v.name ?? ""}
          errors={e.name}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <div hidden={!company}>
            <Field
              name="contact_name"
              label="Contact principal"
              autoComplete="off"
              defaultValue={v.contact_name ?? ""}
              errors={e.contact_name}
            />
          </div>
          <Field name="email" label="Email" type="email" autoComplete="email" defaultValue={v.email ?? ""} errors={e.email} />
          <Field
            name="phone"
            label="Téléphone"
            type="tel"
            autoComplete="tel"
            placeholder="+261 34 00 000 00"
            defaultValue={v.phone ?? ""}
            errors={e.phone}
          />
        </div>
        <TextareaField
          name="address"
          label="Adresse"
          rows={3}
          autoComplete="street-address"
          defaultValue={v.address ?? ""}
          errors={e.address}
        />
      </fieldset>

      <fieldset className="grid gap-5">
        <legend className="type-h3 mb-1">{company ? "Identifiants fiscaux" : "Identification"}</legend>
        <p className="type-small -mt-3 text-muted-foreground">
          {company
            ? "Ils figurent sur les devis et factures adressés à ce client."
            : "Facultatifs. S'ils sont renseignés, ils figurent sur les devis et factures."}
        </p>
        <div className="grid gap-5 sm:grid-cols-3">
          <div hidden={company}>
            <Field name="cin" label="CIN" inputMode="numeric" placeholder="101 211 123 456" defaultValue={v.cin ?? ""} errors={e.cin} />
          </div>
          <Field name="nif" label="NIF" inputMode="numeric" defaultValue={v.nif ?? ""} errors={e.nif} />
          <div hidden={!company}>
            <Field name="stat" label="STAT" defaultValue={v.stat ?? ""} errors={e.stat} />
          </div>
          <div hidden={!company}>
            <Field name="rcs" label="RCS" defaultValue={v.rcs ?? ""} errors={e.rcs} />
          </div>
        </div>
      </fieldset>

      <div className="flex flex-wrap gap-3 border-t pt-6">
        <SubmitButton pendingLabel="Enregistrement…">
          {client ? <Save aria-hidden data-icon="inline-start" /> : <UserPlus aria-hidden data-icon="inline-start" />}
          {client ? "Enregistrer la fiche" : next ? "Créer le client et continuer" : "Créer le client"}
        </SubmitButton>
      </div>
    </form>
  );
}

/** Suppression d'un client sans document (la base refuse sinon). */
export function DeleteClientButton({ id, name, documents }: { id: string; name: string; documents: number }) {
  const [state, action] = useActionState<FormState, FormData>(deleteClientAction, {});
  if (documents > 0) return null;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="lg">
          <Trash2 aria-hidden />
          Supprimer
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Supprimer « {name} » ?</DialogTitle>
          <DialogDescription>Ce client n&apos;a aucun devis ni facture. La fiche sera supprimée définitivement.</DialogDescription>
        </DialogHeader>
        <form action={action} className="grid gap-4">
          <input type="hidden" name="id" value={id} />
          <FormMessage message={state.message} />
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Annuler
              </Button>
            </DialogClose>
            <SubmitButton variant="destructive" size="default" pendingLabel="Suppression…">
              Supprimer le client
            </SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
