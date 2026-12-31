"use client";

import { useActionState, useState } from "react";
import { Check, Copy, Link2, Lock, Save, Send } from "lucide-react";
import { inviteUserAction, newAccessLinkAction, updateUserAction, type InviteState } from "@/server/controllers/user.actions";
import { ROLES, ROLE_LABELS } from "@/shared/permissions";
import type { Profile } from "@/shared/types/domain";
import type { FormState } from "@/shared/validation/auth";
import { Field, FormMessage, SelectField, SubmitButton } from "@/views/forms/fields";
import { Button } from "@/views/ui/button";

const ROLE_OPTIONS = ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }));

type Values = Record<string, string | number | boolean | null | undefined>;

/** Une ligne de la liste : nom, service, rôle et activation d'un collaborateur. */
export function UserRowForm({ profile, isSelf, pendingInvite = false }: { profile: Profile; isSelf: boolean; pendingInvite?: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(updateUserAction, {});
  const v: Values = state.ok || !state.values ? profile : state.values;
  const e = state.fieldErrors ?? {};
  const id = (k: string) => `${k}-${profile.id}`;
  const active = state.ok || !state.values ? profile.is_active : v.is_active === "on";

  return (
    <div className="grid gap-4 rounded-lg border bg-background p-5">
      <form action={action} className="grid gap-4" noValidate aria-label={`Utilisateur ${profile.full_name}`}>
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
            <SelectField
              id={id("role")}
              name="role"
              label="Rôle"
              options={ROLE_OPTIONS}
              defaultValue={String(v.role ?? "")}
              errors={e.role}
            />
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
      {pendingInvite && <AccessLinkForm id={profile.id} />}
    </div>
  );
}

/** Invitation en attente : la personne ne s'est jamais connectée. */
function AccessLinkForm({ id }: { id: string }) {
  const [state, action] = useActionState<InviteState, FormData>(newAccessLinkAction, {});
  return (
    <div className="grid gap-3 border-t pt-4">
      <form action={action} className="flex flex-wrap items-center justify-between gap-3">
        <input type="hidden" name="id" value={id} />
        <p className="type-small text-muted-foreground">Invitation en attente : cette personne ne s&apos;est pas encore connectée.</p>
        <SubmitButton size="default" variant="ghost" pendingLabel="Création…">
          <Link2 aria-hidden data-icon="inline-start" />
          Nouveau lien d&apos;invitation
        </SubmitButton>
      </form>
      {state.link ? (
        <InviteLink link={state.link} message={state.message} ok={state.ok} />
      ) : (
        <FormMessage message={state.message} ok={state.ok} />
      )}
    </div>
  );
}

/**
 * Invitation : par email (Supabase envoie le message) ou par lien, que le Directeur
 * financier transmet lui-même. Dans les deux cas, le compte est actif avec le rôle choisi.
 */
export function InviteUserForm({ emailHint }: { emailHint?: string }) {
  const [state, action] = useActionState<InviteState, FormData>(inviteUserAction, {});
  const v: Values = state.ok ? {} : (state.values ?? {});
  const e = state.fieldErrors ?? {};

  return (
    <div className="grid gap-5">
      <form action={action} className="grid gap-4" noValidate key={state.ok ? state.message : "invite"}>
        {!state.link && <FormMessage message={state.message} ok={state.ok} />}
        <div className="grid gap-4 sm:grid-cols-[1.2fr_1.2fr_1fr]">
          <Field
            id="invite-email"
            name="email"
            label="Email"
            type="email"
            autoComplete="off"
            defaultValue={String(v.email ?? "")}
            errors={e.email}
          />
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
        <div className="flex flex-wrap gap-3">
          <SubmitButton name="mode" value="email" pendingLabel="Envoi…">
            <Send aria-hidden data-icon="inline-start" />
            Envoyer par email
          </SubmitButton>
          <SubmitButton name="mode" value="link" variant="outline" pendingLabel="Création…">
            <Link2 aria-hidden data-icon="inline-start" />
            Créer un lien d&apos;invitation
          </SubmitButton>
        </div>
        {emailHint && <p className="type-small text-muted-foreground">{emailHint}</p>}
      </form>

      {state.link && <InviteLink link={state.link} message={state.message} ok={state.ok} />}
    </div>
  );
}

function InviteLink({ link, message, ok }: { link: string; message?: string; ok?: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="grid gap-3 rounded-lg border border-brand/40 bg-background p-4">
      <FormMessage message={message} ok={ok} />
      <label htmlFor="invite-link" className="text-sm font-medium">
        Lien d&apos;invitation (personnel : ne le partagez qu&apos;avec cette personne)
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id="invite-link"
          readOnly
          value={link}
          onFocus={(ev) => ev.currentTarget.select()}
          className="h-10 min-w-0 flex-1 rounded-md border bg-card px-3 font-mono text-xs text-foreground"
        />
        <Button type="button" onClick={copy} className="min-h-10">
          {copied ? <Check aria-hidden data-icon="inline-start" /> : <Copy aria-hidden data-icon="inline-start" />}
          {copied ? "Copié" : "Copier"}
        </Button>
        <Button asChild variant="outline" className="min-h-10">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(`Bonjour, voici votre invitation à BloomFlow (Oddity in Bloom) : ${link}`)}`}
            target="_blank"
            rel="noreferrer"
          >
            WhatsApp
          </a>
        </Button>
      </div>
      <p className="type-small text-muted-foreground" aria-live="polite">
        Le lien ne sert qu&apos;une fois et expire après le délai réglé dans Supabase (1 heure par défaut). S&apos;il a expiré, créez-en un
        nouveau depuis la liste des collaborateurs (« Nouveau lien d&apos;invitation »).
      </p>
    </div>
  );
}
