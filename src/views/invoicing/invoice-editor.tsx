"use client";

import Link from "next/link";
import { useActionState, useId, useState } from "react";
import { ArrowDown, ArrowUp, CircleAlert, Plus, Save, Send, Trash2, UserPlus } from "lucide-react";
import { Field, FormMessage, SelectField, SubmitButton, TextareaField, type Option, RequiredNote } from "@/views/forms/fields";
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
import { Input } from "@/views/ui/input";
import { saveDraftAction, type DraftState } from "@/server/controllers/invoice.actions";
import { formatAmount, formatDate, formatPercent, type Currency } from "@/shared/format";
import { DOC_LABEL } from "@/shared/invoicing/labels";
import { documentTotals, lineTotal } from "@/shared/invoicing/totals";
import type { InvoiceType } from "@/shared/types/database.types";
import type { LineErrors } from "@/shared/validation/invoicing";
import { cn } from "@/shared/utils";

type Line = { key: string; description: string; quantity: string; unit_price: string; tax_rate: string; discount_rate: string };

export type EditorInitial = {
  id: string;
  client_id: string;
  currency: Currency;
  issue_date: string;
  delay_days: number | null;
  notes: string | null;
  items: { description: string; quantity: number; unit_price: number; tax_rate: number; discount_rate: number }[];
};

const CURRENCY_OPTIONS: Option[] = [
  { value: "MGA", label: "Ariary (MGA)" },
  { value: "EUR", label: "Euro (EUR)" },
  { value: "USD", label: "Dollar US (USD)" },
];
const SYMBOL: Record<Currency, string> = { MGA: "Ar", EUR: "€", USD: "$" };

/** « 1 250,5 » → 1250.5 ; vide ou invalide → 0 (aperçu seulement : le serveur valide). */
function num(s: string): number {
  const n = Number(s.replace(/[\s\u00a0\u202f]/g, "").replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : 0;
}
const fr = (n: number) => String(n).replace(".", ",");

let counter = 0;
const newKey = () => `l${Date.now().toString(36)}${(counter++).toString(36)}`;

function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Éditeur de devis et de factures (brouillons) : en-tête, lignes dynamiques, totaux en direct. */
export function InvoiceEditor({
  type,
  clients,
  defaultClientId,
  defaultTaxRate,
  defaultDelay,
  today,
  initial,
  errorMessage,
}: {
  type: InvoiceType;
  clients: Option[];
  defaultClientId?: string;
  defaultTaxRate: number;
  defaultDelay: number;
  today: string;
  initial?: EditorInitial;
  errorMessage?: string;
}) {
  const formId = useId();
  const [state, action] = useActionState<DraftState, FormData>(saveDraftAction, {});
  const v = state.values ?? {};
  const label = DOC_LABEL[type];
  const blank = (): Line => ({
    key: newKey(),
    description: "",
    quantity: "1",
    unit_price: "",
    tax_rate: fr(defaultTaxRate),
    discount_rate: "0",
  });

  const [lines, setLines] = useState<Line[]>(() => {
    if (v.items) {
      try {
        return (JSON.parse(v.items) as Omit<Line, "key">[]).map((l) => ({ ...l, key: newKey() }));
      } catch {
        /* lignes illisibles : on repart des valeurs initiales */
      }
    }
    if (initial?.items.length) {
      return initial.items.map((i) => ({
        key: newKey(),
        description: i.description,
        quantity: fr(Number(i.quantity)),
        unit_price: fr(Number(i.unit_price)),
        tax_rate: fr(Number(i.tax_rate)),
        discount_rate: fr(Number(i.discount_rate)),
      }));
    }
    return [blank()];
  });
  const [currency, setCurrency] = useState<Currency>((v.currency as Currency) ?? initial?.currency ?? "MGA");
  const [issueDate, setIssueDate] = useState(v.issue_date ?? initial?.issue_date ?? today);
  const [delay, setDelay] = useState(
    v.delay_days ?? (initial ? (initial.delay_days === null ? "" : String(initial.delay_days)) : String(defaultDelay)),
  );

  const parsed = lines.map((l) => ({
    quantity: num(l.quantity),
    unit_price: num(l.unit_price),
    tax_rate: num(l.tax_rate),
    discount_rate: num(l.discount_rate),
  }));
  const totals = documentTotals(parsed);
  const itemsJson = JSON.stringify(
    lines.map((l) => ({
      description: l.description,
      quantity: l.quantity,
      unit_price: l.unit_price,
      tax_rate: l.tax_rate,
      discount_rate: l.discount_rate,
    })),
  );
  const dueDate = /^\d{1,3}$/.test(delay) && /^\d{4}-\d{2}-\d{2}$/.test(issueDate) ? addDays(issueDate, Number(delay)) : null;
  const money = (n: number) => formatAmount(n, { currency });

  const update = (key: string, field: keyof Omit<Line, "key">, value: string) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, [field]: value } : l)));
  const move = (index: number, dir: -1 | 1) =>
    setLines((ls) => {
      const next = [...ls];
      const [item] = next.splice(index, 1);
      next.splice(index + dir, 0, item!);
      return next;
    });

  const lineErrors = state.lineErrors ?? {};
  const message = state.message ?? errorMessage;

  return (
    <form id={formId} action={action} className="grid gap-10" noValidate>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="items" value={itemsJson} />
      <FormMessage message={message} />
      <RequiredNote />

      {/* Client et conditions */}
      <section aria-labelledby={`${formId}-conditions`} className="grid gap-5">
        <h2 id={`${formId}-conditions`} className="type-h3">
          Client et conditions
        </h2>
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          <div className="grid content-start gap-2 md:col-span-2">
            <SelectField
              name="client_id"
              required
              label="Client"
              placeholder="Choisir un client…"
              options={clients}
              defaultValue={v.client_id ?? initial?.client_id ?? defaultClientId ?? ""}
              errors={state.fieldErrors?.client_id}
            />
            <Link
              href={`/clients/nouveau?next=${type === "quote" ? "devis" : "facture"}`}
              className="type-small inline-flex w-fit items-center gap-1.5 font-medium text-brand underline-offset-4 hover:underline"
            >
              <UserPlus aria-hidden className="size-4" />
              Nouveau client
            </Link>
          </div>
          <SelectField
            name="currency"
            required
            label="Devise"
            options={CURRENCY_OPTIONS}
            value={currency}
            onChange={(e) => setCurrency(e.target.value as Currency)}
            errors={state.fieldErrors?.currency}
          />
          <Field
            name="issue_date"
            required
            label={`Date ${type === "quote" ? "du devis" : "de la facture"}`}
            type="date"
            value={issueDate}
            onChange={(e) => setIssueDate(e.target.value)}
            errors={state.fieldErrors?.issue_date}
            hint="À l'émission, elle devient la date du jour."
          />
          <Field
            name="delay_days"
            label={type === "quote" ? "Validité (jours)" : "Délai de paiement (jours)"}
            inputMode="numeric"
            value={delay}
            onChange={(e) => setDelay(e.target.value)}
            errors={state.fieldErrors?.delay_days}
            hint={
              dueDate
                ? `${type === "quote" ? "Valable jusqu'au" : "Échéance le"} ${formatDate(dueDate)}`
                : type === "quote"
                  ? "Vide : sans date de validité."
                  : "Vide : sans échéance."
            }
          />
        </div>
      </section>

      {/* Lignes */}
      <section aria-labelledby={`${formId}-lignes`} className="grid gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id={`${formId}-lignes`} className="type-h3">
            Lignes
          </h2>
          <p className="type-small text-muted-foreground">
            Prix unitaires hors taxes, en {CURRENCY_OPTIONS.find((c) => c.value === currency)?.label}.
          </p>
        </div>

        <div className="hidden grid-cols-[minmax(0,1fr)_6rem_9rem_6rem_6rem_9rem_5.5rem] gap-3 px-3 text-xs font-medium tracking-wide text-muted-foreground uppercase lg:grid">
          <span>
            Désignation
            <span aria-hidden className="ml-0.5 text-negative">
              *
            </span>
          </span>
          <span className="text-right">
            Qté
            <span aria-hidden className="ml-0.5 text-negative">
              *
            </span>
          </span>
          <span className="text-right">
            PU HT ({SYMBOL[currency]})
            <span aria-hidden className="ml-0.5 text-negative">
              *
            </span>
          </span>
          <span className="text-right">Remise %</span>
          <span className="text-right">TVA %</span>
          <span className="text-right">Total HT</span>
          <span className="sr-only">Actions</span>
        </div>

        <ol className="grid gap-3">
          {lines.map((line, i) => {
            const err: LineErrors = lineErrors[i] ?? {};
            const n = i + 1;
            const cell = (field: keyof Omit<Line, "key">, labelText: string, extra?: string, required = false) => (
              <label className={cn("grid gap-1", extra)}>
                <span className="text-xs font-medium text-muted-foreground lg:sr-only">
                  {labelText}
                  {required && (
                    <span aria-hidden className="ml-0.5 text-negative">
                      *
                    </span>
                  )}
                  <span className="sr-only">, ligne {n}</span>
                </span>
                <Input
                  value={line[field]}
                  onChange={(e) => update(line.key, field, e.target.value)}
                  aria-required={required || undefined}
                  inputMode={field === "description" ? undefined : "decimal"}
                  aria-invalid={err[field] ? true : undefined}
                  className={cn(field !== "description" && "text-right tabular-nums")}
                  placeholder={field === "description" ? "Ex. : Conception d'un logo" : undefined}
                />
              </label>
            );
            return (
              <li key={line.key} className="grid gap-2 rounded-lg border bg-card p-3">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-[minmax(0,1fr)_6rem_9rem_6rem_6rem_9rem_5.5rem] lg:items-end">
                  {cell("description", "Désignation", "col-span-2 sm:col-span-4 lg:col-span-1", true)}
                  {cell("quantity", "Quantité", undefined, true)}
                  {cell("unit_price", `Prix unitaire HT (${SYMBOL[currency]})`, undefined, true)}
                  {cell("discount_rate", "Remise %")}
                  {cell("tax_rate", "TVA %")}
                  <div className="grid gap-1">
                    <span className="text-xs font-medium text-muted-foreground lg:sr-only">Total HT</span>
                    <output className="type-amount flex h-10 items-center justify-end text-foreground" aria-label={`Total HT, ligne ${n}`}>
                      {money(lineTotal(parsed[i]!))}
                    </output>
                  </div>
                  <div className="col-span-2 flex justify-end gap-0.5 sm:col-span-4 lg:col-span-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={i === 0}
                      onClick={() => move(i, -1)}
                      aria-label={`Monter la ligne ${n}`}
                    >
                      <ArrowUp aria-hidden />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={i === lines.length - 1}
                      onClick={() => move(i, 1)}
                      aria-label={`Descendre la ligne ${n}`}
                    >
                      <ArrowDown aria-hidden />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={lines.length === 1}
                      onClick={() => setLines((ls) => ls.filter((l) => l.key !== line.key))}
                      aria-label={`Supprimer la ligne ${n}`}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </div>
                </div>
                {Object.values(err).length > 0 && (
                  <p className="type-small flex items-center gap-1.5 text-negative">
                    <CircleAlert aria-hidden className="size-4 shrink-0" />
                    Ligne {n} : {Object.values(err)[0]}
                  </p>
                )}
              </li>
            );
          })}
        </ol>

        <div>
          <Button type="button" variant="outline" onClick={() => setLines((ls) => [...ls, blank()])}>
            <Plus aria-hidden />
            Ajouter une ligne
          </Button>
        </div>

        {state.fieldErrors?.items && (
          <p className="type-small flex items-center gap-1.5 text-negative">
            <CircleAlert aria-hidden className="size-4 shrink-0" />
            {state.fieldErrors.items[0]}
          </p>
        )}

        {/* Totaux */}
        <dl className="ml-auto grid w-full max-w-sm gap-2 rounded-lg border bg-card p-5" aria-live="polite">
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Total HT</dt>
            <dd className="type-amount">{money(totals.subtotal)}</dd>
          </div>
          {totals.byRate.map((r) => (
            <div key={r.rate} className="flex justify-between gap-4">
              <dt className="text-muted-foreground">TVA {formatPercent(r.rate)}</dt>
              <dd className="type-amount">{money(r.tax)}</dd>
            </div>
          ))}
          <div className="mt-2 flex items-baseline justify-between gap-4 border-t pt-3">
            <dt className="font-semibold text-heading">Total TTC</dt>
            <dd className="type-amount-xl text-heading">{money(totals.total)}</dd>
          </div>
        </dl>
      </section>

      <TextareaField
        name="notes"
        label="Conditions et remarques"
        rows={3}
        placeholder="Ex. : acompte de 30 % à la commande, livraison sous 15 jours."
        defaultValue={v.notes ?? initial?.notes ?? ""}
        errors={state.fieldErrors?.notes}
        hint="Visibles sur le document envoyé au client."
      />

      <div className="flex flex-wrap items-center gap-3 border-t pt-6">
        <SubmitButton name="intent" value="save" pendingLabel="Enregistrement…">
          <Save aria-hidden data-icon="inline-start" />
          Enregistrer le brouillon
        </SubmitButton>
        <Dialog>
          <DialogTrigger asChild>
            <Button type="button" variant="outline" size="lg">
              <Send aria-hidden />
              Enregistrer et émettre
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Émettre {label.the} ?</DialogTitle>
              <DialogDescription>
                {label.one} recevra son numéro définitif ({type === "quote" ? "DEV" : "FAC"}-AAAA-NNNN), daté d&apos;aujourd&apos;hui. Il ne
                sera plus modifiable : pour corriger, il faudra l&apos;annuler et en créer un nouveau.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  Continuer la saisie
                </Button>
              </DialogClose>
              <SubmitButton form={formId} name="intent" value="issue" size="default" pendingLabel="Émission…">
                <Send aria-hidden data-icon="inline-start" />
                Émettre {label.the}
              </SubmitButton>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <p className="type-small text-muted-foreground">Le brouillon reste modifiable et n&apos;a pas encore de numéro.</p>
      </div>
    </form>
  );
}
