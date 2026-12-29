"use client";

import { useState, type ComponentProps, type ReactNode } from "react";
import { Eye, EyeOff, type LucideIcon } from "lucide-react";
import { Messages, SubmitButton as BaseSubmitButton, useIds } from "@/components/forms/fields";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export { Field, FormMessage } from "@/components/forms/fields";

/** Sur les écrans d'authentification, le bouton d'envoi occupe toute la largeur. */
export function SubmitButton(props: ComponentProps<typeof BaseSubmitButton>) {
  return <BaseSubmitButton fullWidth {...props} />;
}

/**
 * Champ d'authentification : pictogramme à gauche, champ de 44 px de haut.
 * Pour un mot de passe, un bouton permet d'afficher ou de masquer la saisie.
 * `aside` se place à droite du libellé (ex. lien « Mot de passe oublié ? »).
 */
export function AuthField({
  name,
  label,
  icon: Icon,
  errors,
  hint,
  aside,
  type = "text",
  className,
  ...props
}: {
  name: string;
  label: string;
  icon: LucideIcon;
  errors?: string[];
  hint?: ReactNode;
  aside?: ReactNode;
} & ComponentProps<typeof Input>) {
  const ids = useIds(name, errors, hint);
  const [visible, setVisible] = useState(false);
  const isPassword = type === "password";

  return (
    <div className={cn("grid content-start gap-2", className)}>
      <div className="flex items-baseline justify-between gap-4">
        <Label htmlFor={name}>{label}</Label>
        {aside}
      </div>
      <div className="relative">
        <Icon aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          id={name}
          name={name}
          type={isPassword && visible ? "text" : type}
          aria-invalid={ids.invalid}
          aria-describedby={ids.describedBy}
          className={cn("h-11 pl-11", isPassword && "pr-12")}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
            aria-pressed={visible}
            aria-controls={name}
            className="absolute top-1/2 right-1 grid size-9 -translate-y-1/2 place-items-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {visible ? <EyeOff aria-hidden className="size-4.5" /> : <Eye aria-hidden className="size-4.5" />}
          </button>
        )}
      </div>
      <Messages errors={errors} hint={hint} errorId={ids.errorId} hintId={ids.hintId} />
    </div>
  );
}
