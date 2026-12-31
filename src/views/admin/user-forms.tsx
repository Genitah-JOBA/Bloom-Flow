"use client";

import { useActionState } from "react";
import { Lock, Save, Send } from "lucide-react";
import { inviteUserAction, updateUserAction } from "@/server/controllers/user.actions";
import { ROLES, ROLE_LABELS } from "@/shared/permissions";
import type { Profile } from "@/shared/types/domain";
import type { FormState } from "@/shared/validation/auth";
import { Field, FormMessage, SelectField, SubmitButton } from "@/views/forms/fields";

const ROLE_OPTIONS = ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }));

type Values = Record<string, string | number | boolean | null | undefined>;

/** Une ligne de la liste : nom, service, rôle et activation d'un collaborateur. */
export function UserRowForm({ profile, isSelf }: { profile: Profile; isSelf: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(updateUserAction, {});
  const v: Values = state.ok || !state.values ? profile : state.values;
  const e = state.fieldErrors ?? {};
  const id = (k: string) => `${k}-${profile.id}`;
  const active = state.ok || !state.values ? profile.is_active : v.is_active === "on";

  return (
    <form action={action} className="grid gap-4 rounded-lg border bg-background p-5" noValidate aria-label={`Utilisateur ${profile.full_name}`}>
      <input type="hidden" name="id" value={profile.id} />
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="min-w-0 truncate text-sm text-muted-foreground">{profile.email}</p>
        <span
          className={
            active
              ? "inline-flex rounded-full border border-brand/40 px-2 py-0.5 text-xs font-medium text-foreground"
              : "inline-flex rounded-full border px-2 py-0.5 text-xs font-medium text-muted-foreground"
          }
        >
          {active ? "Actif" : "Inactif"}
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr]">
        <Field id={id("full_name")} name="full_name" label="Nom complet" defaultValue={String(v.full_name ?? "")} errors={e.full_name} />
        <Field id={id("department")} name="department" label="Service" defaultValue={String(v.department ?? "")} errors={e.department} />
        {isSelf ? (
          <div className="grid content-start gap-2">
            <span className="text-sm font-medium">Rôle</span>
            <p className="flex h-10 items-center gap-2 rounded-md border border-dashed px-3 text-sm text-muted-foreground">
              <Lock aria-hidden className="size-4" />
              {ROLE_LABELS[profile.role]}
            </p>
            <input type="hidden" name="role" value={profile.role} />
          </div>
        ) : (
          <SelectField id={id("role")} name="role" label="Rôle" options={ROLE_OPTIONS} defaultValue={String(v.role ?? "")} errors={e.role} />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        {isSelf ? (
          <>
            <input type="hidden" name="is_active" value="on" />
            <p className="type-small text-muted-foreground">C&apos;est votre compte : votre rôle et votre activation sont verrouillés.</p>
          </>
        ) : (
          <label className="flex min-h-10 cursor-pointer items-center gap-3 text-sm">
            <input
              type="checkbox"
              name="is_active"
              defaultChecked={active}
              key={String(active)}
              className="size-5 accent-[var(--brand)]"
            />
            Compte actif (peut se connecter)
          </label>
        )}
        <SubmitButton size="default" variant="outline" pendingLabel="Enregistrement…">
          <Save aria-hidden data-icon="inline-start" />
          Enregistrer
        </SubmitButton>
      </div>
      <FormMessage message={state.message} ok={state.ok} />
    </form>
  );
}

/** Invitation par email : le collaborateur reçoit un lien pour choisir son mot de passe. */
export function InviteUserForm() {
  const [state, action] = useActionState<FormState, FormData>(inviteUserAction, {});
  const v: Values = state.ok ? {} : (state.values ?? {});
  const e = state.fieldErrors ?? {};

  return (
    <form action={action} className="grid gap-4" noValidate key={state.ok ? state.message : "invite"}>
      <FormMessage message={state.message} ok={state.ok} />
      <div className="grid gap-4 sm:grid-cols-[1.2fr_1.2fr_1fr]">
        <Field id="invite-email" name="email" label="Email" type="email" autoComplete="off" defaultValue={String(v.email ?? "")} errors={e.email} />
        <Field id="invite-name" name="full_name" label="Nom complet" defaultValue={String(v.full_name ?? "")} errors={e.full_name} />
        <SelectField
          id="invite-role"
          name="role"
          label="Rôle"
          placeholder="Choisir…"
          options={ROLE_OPTIONS}
          defaultValue={String(v.role ?? "")}
          errors={e.role}
        />
      </div>
      <div>
        <SubmitButton pendingLabel="Envoi…">
          <Send aria-hidden data-icon="inline-start" />
          Envoyer l&apos;invitation
        </SubmitButton>
      </div>
    </form>
  );
}
