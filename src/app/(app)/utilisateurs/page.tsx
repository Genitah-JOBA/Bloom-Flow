import type { Metadata } from "next";
import { Suspense } from "react";
import { loadUsers } from "@/server/controllers/user.loaders";
import { ROLES, ROLE_LABELS } from "@/shared/permissions";
import { InviteUserForm, UserRowForm } from "@/views/admin/user-forms";
import { EmptyState, PageHeader, TableSkeleton } from "@/views/layout/page-header";

export const metadata: Metadata = { title: "Utilisateurs et rôles" };

const ROLE_SUMMARY: Record<(typeof ROLES)[number], string> = {
  dg: "Tableau de bord, demandes de dépense et suivi de ses propres demandes.",
  cto: "Tableau de bord, demandes de dépense et suivi de ses propres demandes.",
  admin: "Tout : validation des dépenses, entrées et virements, factures, comptes, exports, journal d'audit, utilisateurs.",
  investor: "Consultation de toutes les transactions (lecture seule) et export PDF.",
};

export default function UsersPage() {
  return (
    <div className="mx-auto grid max-w-6xl gap-8">
      <PageHeader
        overline="Administration"
        title="Utilisateurs et rôles"
        description="Attribuez un rôle à chaque collaborateur et activez son compte. Un compte inactif ne peut plus se connecter ; son historique reste dans le journal d'audit."
      />
      <Suspense fallback={<TableSkeleton rows={6} />}>
        <Users />
      </Suspense>
    </div>
  );
}

async function Users() {
  const { me, profiles, details, neverSignedIn, canInvite } = await loadUsers();
  const waiting = new Set(neverSignedIn);
  const pending = profiles.filter((p) => !p.is_active);

  return (
    <div className="grid gap-10">
      <section aria-labelledby="inviter" className="grid gap-4 rounded-lg border bg-card p-6">
        <h2 id="inviter" className="type-h3">
          Ajouter un collaborateur
        </h2>
        {canInvite ? (
          <InviteUserForm emailHint="L'email passe par Supabase : sans SMTP configuré, il n'arrive qu'aux membres de votre projet Supabase. Le lien d'invitation fonctionne toujours, à transmettre par WhatsApp ou Messenger." />
        ) : (
          <div className="type-body grid gap-2 text-muted-foreground">
            <p>
              L&apos;invitation est prête mais pas encore activée sur ce serveur : il lui manque la <strong className="text-foreground">clé secrète Supabase</strong>.
            </p>
            <ol className="ml-5 list-decimal space-y-1">
              <li>
                Supabase › <span className="text-foreground">Project Settings › API Keys</span> › « Secret keys » : copiez la clé (sb_secret_…).
              </li>
              <li>
                Ajoutez la ligne <code className="rounded bg-muted px-1.5 py-0.5 text-foreground">SUPABASE_SECRET_KEY=…</code> dans le fichier{" "}
                <code className="rounded bg-muted px-1.5 py-0.5 text-foreground">.env.local</code> (et dans les variables d&apos;environnement de Vercel en production), puis redémarrez le serveur.
              </li>
            </ol>
            <p className="type-small">Cette clé reste sur le serveur : elle n&apos;est jamais envoyée au navigateur.</p>
          </div>
        )}
      </section>

      <section aria-labelledby="liste" className="grid gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="liste" className="type-h3">
            Collaborateurs
          </h2>
          <p className="type-small text-muted-foreground">
            {profiles.length} compte{profiles.length > 1 ? "s" : ""}
            {pending.length > 0 && ` · ${pending.length} en attente d'activation`}
          </p>
        </div>
        {profiles.length ? (
          <div className="grid gap-3">
            {[...pending, ...profiles.filter((p) => p.is_active)].map((p) => (
              <UserRowForm key={p.id} profile={p} details={details[p.id]} isSelf={p.id === me.id} pendingInvite={waiting.has(p.id)} />
            ))}
          </div>
        ) : (
          <EmptyState title="Aucun compte">Aucun profil n&apos;a encore été créé.</EmptyState>
        )}
      </section>

      <section aria-labelledby="roles" className="grid gap-3">
        <h2 id="roles" className="type-h3">
          Ce que permet chaque rôle
        </h2>
        <dl className="grid gap-3 sm:grid-cols-2">
          {ROLES.map((r) => (
            <div key={r} className="rounded-lg border p-4">
              <dt className="font-medium">{ROLE_LABELS[r]}</dt>
              <dd className="type-small mt-1 text-muted-foreground">{ROLE_SUMMARY[r]}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
