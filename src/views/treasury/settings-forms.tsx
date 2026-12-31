"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Archive, ArchiveRestore, Pencil, Plus } from "lucide-react";
import { AmountField, Field, FormMessage, SelectField, SubmitButton, RequiredNote } from "@/views/forms/fields";
import { Button } from "@/views/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/views/ui/dialog";
import {
  createAccount,
  createCategory,
  setAccountArchived,
  setCategoryArchived,
  updateAccount,
  updateCategory,
} from "@/server/controllers/settings.actions";
import type { FormState } from "@/shared/validation/auth";
import { ACCOUNT_TYPE_LABELS, ACCOUNT_TYPES, CURRENCIES } from "@/shared/validation/treasury";
import type { AccountType, CategoryType, CurrencyCode } from "@/shared/types/database.types";

const TYPE_OPTIONS = ACCOUNT_TYPES.map((t) => ({ value: t, label: ACCOUNT_TYPE_LABELS[t] }));
const CURRENCY_OPTIONS = CURRENCIES.map((c) => ({
  value: c,
  label: c === "MGA" ? "Ariary (MGA)" : c === "EUR" ? "Euro (EUR)" : "Dollar US (USD)",
}));

/** Couleurs proposées pour les catégories : la palette de la charte. */
const CATEGORY_COLORS = [
  { value: "#4A2C1D", label: "Chocolat" },
  { value: "#9A5F2E", label: "Cuivre" },
  { value: "#D9A066", label: "Caramel" },
  { value: "#1F130E", label: "Espresso" },
  { value: "#C9B293", label: "Sable foncé" },
  { value: "#6E5444", label: "Brun gris" },
  { value: "#3F6B3C", label: "Vert" },
  { value: "#A8322A", label: "Rouge" },
];

/** Réinitialise un formulaire après un enregistrement réussi. */
function useResetOnSuccess(state: FormState) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  return ref;
}

// --- Comptes -----------------------------------------------------------------

export function CreateAccountForm() {
  const [state, action] = useActionState<FormState, FormData>(createAccount, {});
  const ref = useResetOnSuccess(state);
  const v = state.ok ? {} : (state.values ?? {});
  return (
    <form ref={ref} action={action} className="grid gap-4 rounded-lg border bg-card p-5" noValidate>
      <h3 className="type-h3">Nouveau compte</h3>
      <FormMessage message={state.message} ok={state.ok} />
      <RequiredNote />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          name="name"
          required
          label="Nom"
          placeholder="Ex. : BOA compte courant"
          defaultValue={v.name}
          errors={state.fieldErrors?.name}
        />
        <SelectField
          name="type"
          required
          label="Type"
          options={TYPE_OPTIONS}
          defaultValue={v.type ?? "bank"}
          errors={state.fieldErrors?.type}
        />
        <SelectField
          name="currency"
          required
          label="Devise"
          options={CURRENCY_OPTIONS}
          defaultValue={v.currency ?? "MGA"}
          errors={state.fieldErrors?.currency}
          hint="Modifiable tant que le compte n'a aucun mouvement."
        />
        <AmountField
          name="initial_balance"
          required
          label="Solde initial"
          currency=""
          defaultValue={v.initial_balance ?? "0"}
          errors={state.fieldErrors?.initial_balance}
          hint="Solde à la date d'ouverture dans BloomFlow. Modifiable tant que le compte n'a aucun mouvement."
        />
      </div>
      <div>
        <SubmitButton pendingLabel="Création…">
          <Plus aria-hidden data-icon="inline-start" />
          Créer le compte
        </SubmitButton>
      </div>
    </form>
  );
}

export function EditAccountDialog({
  account,
}: {
  account: { id: string; name: string; type: AccountType; currency: CurrencyCode; initial_balance: number };
}) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState<FormState, FormData>(async (prev, formData) => {
    const result = await updateAccount(prev, formData);
    if (result.ok) setOpen(false);
    return result;
  }, {});
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={`Modifier le compte ${account.name}`}>
          <Pencil aria-hidden data-icon="inline-start" />
          Modifier
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Modifier le compte</DialogTitle>
          <DialogDescription>
            La devise et le solde initial ne sont modifiables que tant que le compte n&apos;a aucun mouvement.
          </DialogDescription>
        </DialogHeader>
        <form action={action} className="grid gap-4" noValidate>
          <input type="hidden" name="id" value={account.id} />
          <FormMessage message={state.ok ? undefined : state.message} />
          <Field name="name" required label="Nom" defaultValue={state.values?.name ?? account.name} errors={state.fieldErrors?.name} />
          <SelectField name="type" required label="Type" options={TYPE_OPTIONS} defaultValue={state.values?.type ?? account.type} />
          <SelectField
            name="currency"
            required
            label="Devise"
            options={CURRENCY_OPTIONS}
            defaultValue={state.values?.currency ?? account.currency}
            errors={state.fieldErrors?.currency}
          />
          <AmountField
            name="initial_balance"
            required
            label="Solde initial"
            currency=""
            defaultValue={state.values?.initial_balance ?? String(account.initial_balance).replace(".", ",")}
            errors={state.fieldErrors?.initial_balance}
            hint="Solde réel à la date d'ouverture dans BloomFlow."
          />
          <DialogFooter>
            <SubmitButton pendingLabel="Enregistrement…">Enregistrer</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Archiver / réactiver un compte ou une catégorie (aucune suppression : l'historique reste intact). */
export function ArchiveButton({ kind, id, name, archived }: { kind: "account" | "category"; id: string; name: string; archived: boolean }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = () =>
    startTransition(async () => {
      const fn = kind === "account" ? setAccountArchived : setCategoryArchived;
      const result = await fn(id, !archived);
      setError(result.ok ? null : (result.message ?? "Échec de l'opération."));
    });
  return (
    <span className="inline-flex flex-col items-end">
      <Button variant="ghost" size="sm" onClick={run} disabled={pending} aria-label={`${archived ? "Réactiver" : "Archiver"} ${name}`}>
        {archived ? <ArchiveRestore aria-hidden data-icon="inline-start" /> : <Archive aria-hidden data-icon="inline-start" />}
        {archived ? "Réactiver" : "Archiver"}
      </Button>
      {error && (
        <span role="alert" className="type-small text-negative">
          {error}
        </span>
      )}
    </span>
  );
}

// --- Catégories --------------------------------------------------------------

function ColorPicker({ defaultValue, name = "color_hex" }: { defaultValue: string; name?: string }) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">Couleur</legend>
      <div className="flex flex-wrap gap-2">
        {CATEGORY_COLORS.map((c) => (
          <label key={c.value} className="relative grid size-10 cursor-pointer place-items-center rounded-md">
            <input
              type="radio"
              name={name}
              value={c.value}
              defaultChecked={c.value.toLowerCase() === defaultValue.toLowerCase()}
              className="peer sr-only"
              aria-label={c.label}
            />
            <span
              aria-hidden
              className="size-7 rounded-full ring-offset-2 ring-offset-background peer-checked:ring-2 peer-checked:ring-ring peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50"
              style={{ backgroundColor: c.value }}
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function CreateCategoryForm() {
  const [state, action] = useActionState<FormState, FormData>(createCategory, {});
  const ref = useResetOnSuccess(state);
  const v = state.ok ? {} : (state.values ?? {});
  return (
    <form ref={ref} action={action} className="grid gap-4 rounded-lg border bg-card p-5" noValidate>
      <h3 className="type-h3">Nouvelle catégorie</h3>
      <FormMessage message={state.message} ok={state.ok} />
      <RequiredNote />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="name" required label="Nom" placeholder="Ex. : Carburant" defaultValue={v.name} errors={state.fieldErrors?.name} />
        <SelectField
          name="type"
          required
          label="Type"
          options={[
            { value: "expense", label: "Sortie (dépense)" },
            { value: "income", label: "Entrée" },
          ]}
          defaultValue={v.type ?? "expense"}
          errors={state.fieldErrors?.type}
        />
      </div>
      <ColorPicker defaultValue={v.color_hex ?? "#9A5F2E"} />
      <div>
        <SubmitButton pendingLabel="Création…">
          <Plus aria-hidden data-icon="inline-start" />
          Créer la catégorie
        </SubmitButton>
      </div>
    </form>
  );
}

export function EditCategoryDialog({ category }: { category: { id: string; name: string; type: CategoryType; color_hex: string } }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState<FormState, FormData>(async (prev, formData) => {
    const result = await updateCategory(prev, formData);
    if (result.ok) setOpen(false);
    return result;
  }, {});
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={`Modifier la catégorie ${category.name}`}>
          <Pencil aria-hidden data-icon="inline-start" />
          Modifier
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Modifier la catégorie</DialogTitle>
          <DialogDescription>Le type (entrée ou sortie) reste figé.</DialogDescription>
        </DialogHeader>
        <form action={action} className="grid gap-4" noValidate>
          <input type="hidden" name="id" value={category.id} />
          <FormMessage message={state.ok ? undefined : state.message} />
          <Field name="name" required label="Nom" defaultValue={state.values?.name ?? category.name} errors={state.fieldErrors?.name} />
          <ColorPicker defaultValue={state.values?.color_hex ?? category.color_hex} />
          <DialogFooter>
            <SubmitButton pendingLabel="Enregistrement…">Enregistrer</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
