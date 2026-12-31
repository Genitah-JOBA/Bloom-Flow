"use client";

import type { ComponentProps, ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { ChevronDown, CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import { Button } from "@/views/ui/button";
import { Input } from "@/views/ui/input";
import { Label } from "@/views/ui/label";
import { Textarea } from "@/views/ui/textarea";
import { cn } from "@/shared/utils";

/**
 * Champs de formulaire BloomFlow : libellé visible, message d'aide ou d'erreur relié
 * par aria-describedby, cible de 40 px de haut au minimum.
 */

type FieldChrome = { name: string; label: string; errors?: string[]; hint?: ReactNode; className?: string; required?: boolean };

/**
 * Libellé de champ. Un champ obligatoire porte un astérisque rouge ; il est annoncé
 * « obligatoire » aux lecteurs d'écran via aria-required sur le champ lui-même.
 */
export function FieldLabel({ htmlFor, label, required }: { htmlFor: string; label: string; required?: boolean }) {
  return (
    <Label htmlFor={htmlFor}>
      {label}
      {required && (
        <span aria-hidden className="ml-0.5 text-negative">
          *
        </span>
      )}
    </Label>
  );
}

/** Légende à placer en tête des formulaires qui ont des champs obligatoires. */
export function RequiredNote({ className }: { className?: string }) {
  return (
    <p className={cn("type-small text-muted-foreground", className)}>
      Les champs marqués d&apos;un <span className="font-semibold text-negative">*</span> sont obligatoires.
    </p>
  );
}

export function useIds(name: string, errors?: string[], hint?: ReactNode) {
  const errorId = `${name}-erreur`;
  const hintId = `${name}-aide`;
  const describedBy = [errors?.length ? errorId : null, hint ? hintId : null].filter(Boolean).join(" ") || undefined;
  return { errorId, hintId, describedBy, invalid: errors?.length ? true : undefined };
}

export function Messages({ errors, hint, errorId, hintId }: { errors?: string[]; hint?: ReactNode; errorId: string; hintId: string }) {
  return (
    <>
      {hint && !errors?.length && (
        <p id={hintId} className="type-small text-muted-foreground">
          {hint}
        </p>
      )}
      {errors?.length ? (
        <p id={errorId} className="type-small flex items-center gap-1.5 text-negative">
          <CircleAlert aria-hidden className="size-4 shrink-0" />
          {errors[0]}
        </p>
      ) : null}
    </>
  );
}

export function Field({ name, label, errors, hint, className, required, ...props }: FieldChrome & ComponentProps<typeof Input>) {
  const ids = useIds(props.id ?? name, errors, hint);
  return (
    <div className={cn("grid content-start gap-2", className)}>
      <FieldLabel htmlFor={props.id ?? name} label={label} required={required} />
      <Input
        id={name}
        name={name}
        aria-required={required || undefined}
        aria-invalid={ids.invalid}
        aria-describedby={ids.describedBy}
        {...props}
      />
      <Messages errors={errors} hint={hint} errorId={ids.errorId} hintId={ids.hintId} />
    </div>
  );
}

/** Montant : saisie à la française, devise affichée à droite, chiffres tabulaires. */
export function AmountField({
  name,
  label,
  errors,
  hint,
  currency = "Ar",
  className,
  required,
  ...props
}: FieldChrome & { currency?: string } & ComponentProps<typeof Input>) {
  const ids = useIds(name, errors, hint);
  return (
    <div className={cn("grid content-start gap-2", className)}>
      <FieldLabel htmlFor={name} label={label} required={required} />
      <div className="relative">
        <Input
          id={name}
          name={name}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0,00"
          className="pr-12 text-right font-semibold tabular-nums"
          aria-required={required || undefined}
          aria-invalid={ids.invalid}
          aria-describedby={ids.describedBy}
          {...props}
        />
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
          {currency}
        </span>
      </div>
      <Messages errors={errors} hint={hint} errorId={ids.errorId} hintId={ids.hintId} />
    </div>
  );
}

export type Option = { value: string; label: string; group?: string };

/** Liste déroulante native (accessible, fonctionne sans JavaScript, envoyée telle quelle dans le FormData). */
export function SelectField({
  name,
  label,
  errors,
  hint,
  options,
  placeholder,
  className,
  required,
  ...props
}: FieldChrome & { options: Option[]; placeholder?: string } & ComponentProps<"select">) {
  const ids = useIds(props.id ?? name, errors, hint);
  const groups = [...new Set(options.map((o) => o.group))];
  const renderOptions = (list: Option[]) =>
    list.map((o) => (
      <option key={o.value} value={o.value}>
        {o.label}
      </option>
    ));
  return (
    <div className={cn("grid content-start gap-2", className)}>
      <FieldLabel htmlFor={props.id ?? name} label={label} required={required} />
      <div className="relative">
        <select
          id={name}
          name={name}
          aria-required={required || undefined}
          aria-invalid={ids.invalid}
          aria-describedby={ids.describedBy}
          className="h-10 w-full appearance-none rounded-md border border-input bg-background pr-9 pl-3 text-sm text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20"
          {...props}
        >
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {groups.length > 1 || groups[0]
            ? groups.map((g) => (
                <optgroup key={g ?? "_"} label={g ?? "Autres"}>
                  {renderOptions(options.filter((o) => o.group === g))}
                </optgroup>
              ))
            : renderOptions(options)}
        </select>
        <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" />
      </div>
      <Messages errors={errors} hint={hint} errorId={ids.errorId} hintId={ids.hintId} />
    </div>
  );
}

export function TextareaField({ name, label, errors, hint, className, required, ...props }: FieldChrome & ComponentProps<typeof Textarea>) {
  const ids = useIds(name, errors, hint);
  return (
    <div className={cn("grid content-start gap-2", className)}>
      <FieldLabel htmlFor={name} label={label} required={required} />
      <Textarea
        id={name}
        name={name}
        aria-required={required || undefined}
        aria-invalid={ids.invalid}
        aria-describedby={ids.describedBy}
        {...props}
      />
      <Messages errors={errors} hint={hint} errorId={ids.errorId} hintId={ids.hintId} />
    </div>
  );
}

/** Bouton d'envoi désactivé pendant l'envoi. `name`/`value` permettent plusieurs intentions. */
export function SubmitButton({
  children,
  pendingLabel,
  fullWidth = false,
  ...props
}: { children: ReactNode; pendingLabel: string; fullWidth?: boolean } & ComponentProps<typeof Button>) {
  const { pending, data } = useFormStatus();
  // Avec plusieurs boutons, seul celui qui a été cliqué affiche l'état d'envoi.
  const mine = pending && (!props.name || data?.get(props.name) === props.value);
  return (
    <Button type="submit" size="lg" className={cn(fullWidth && "w-full")} disabled={pending} {...props}>
      {mine && <LoaderCircle aria-hidden className="animate-spin" />}
      {mine ? pendingLabel : children}
    </Button>
  );
}

/** Message global du formulaire (erreur ou succès), annoncé aux lecteurs d'écran. */
export function FormMessage({ message, ok }: { message?: string; ok?: boolean }) {
  if (!message) return null;
  return (
    <p
      role={ok ? "status" : "alert"}
      className={cn("type-small flex gap-2 rounded-md px-3 py-2.5", ok ? "bg-positive-bg text-positive" : "bg-negative-bg text-negative")}
    >
      {ok ? (
        <CircleCheck aria-hidden className="size-4 shrink-0 translate-y-px" />
      ) : (
        <CircleAlert aria-hidden className="size-4 shrink-0 translate-y-px" />
      )}
      {message}
    </p>
  );
}
