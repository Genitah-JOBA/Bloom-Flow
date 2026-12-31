import type { Metadata } from "next";
import { Suspense } from "react";
import { Check, Minus } from "lucide-react";
import { loadCurrentUser } from "@/server/controllers/session.loaders";
import { can, PERMISSION_LABELS, PERMISSIONS, ROLE_LABELS, type Permission } from "@/shared/permissions";

export const metadata: Metadata = { title: "Accueil" };

const PHASES = [
  { n: 1, title: "Socle : base de données, sécurité et connexion", done: true },
  { n: 2, title: "Trésorerie et validation des dépenses", done: true },
  { n: 3, title: "Facturation, devis et clients", done: true },
  { n: 4, title: "Tableau de bord, exports et mise en production", done: false, current: true },
];

export default function HomePage() {
  return (
    <div className="mx-auto grid max-w-5xl gap-12">
      <Suspense fallback={<WelcomeSkeleton />}>
        <Welcome />
      </Suspense>

      <section aria-labelledby="avancement" className="grid gap-5">
        <h2 id="avancement" className="section-title">
          Avancement du projet
        </h2>
        <ol className="grid gap-3 sm:grid-cols-2">
          {PHASES.map((phase) => (
            <li key={phase.n} className="flex items-start gap-3 rounded-lg border bg-card p-4">
              <span
                className={
                  phase.done
                    ? "grid size-7 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"
                    : "grid size-7 shrink-0 place-items-center rounded-full border border-input text-[13px] font-semibold text-muted-foreground"
                }
              >
                {phase.done ? <Check aria-hidden className="size-4" /> : phase.n}
              </span>
              <div>
                <p className="type-eyebrow text-muted-foreground">
                  Phase {phase.n} · {phase.done ? "Livrée" : "current" in phase && phase.current ? "En cours : reste la mise en production" : "À venir"}
                </p>
                <p className="mt-1 font-semibold text-foreground">{phase.title}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

async function Welcome() {
  const user = await loadCurrentUser();
  const firstName = (user.fullName || user.email).split(/\s+/)[0];
  const permissions = Object.keys(PERMISSIONS) as Permission[];

  return (
    <section aria-labelledby="bienvenue" className="grid gap-8">
      <div>
        <p className="type-overline">{ROLE_LABELS[user.role]}</p>
        <h1 id="bienvenue" className="type-display mt-2">
          Bonjour, {firstName}
        </h1>
        <p className="type-body mt-3 max-w-2xl text-muted-foreground">
          Bienvenue sur BloomFlow, le portail de trésorerie d&apos;Oddity in Bloom. Voici ce que votre rôle vous permet de
          faire.
        </p>
      </div>

      <div className="grid gap-4">
        <h2 className="section-title">Vos accès</h2>
        <ul className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
          {permissions.map((permission) => {
            const allowed = can(user.role, permission);
            return (
              <li key={permission} className="flex min-h-10 items-center gap-3 border-b border-border/70 py-2">
                {allowed ? (
                  <Check aria-hidden className="size-4 shrink-0 text-brand" />
                ) : (
                  <Minus aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                )}
                <span className={allowed ? "text-foreground" : "text-muted-foreground"}>
                  {PERMISSION_LABELS[permission]}
                  <span className="sr-only">{allowed ? " : autorisé" : " : non autorisé"}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

function WelcomeSkeleton() {
  return (
    <div aria-hidden className="grid gap-4">
      <div className="h-4 w-40 animate-pulse rounded bg-muted" />
      <div className="h-12 w-80 animate-pulse rounded bg-muted" />
      <div className="h-40 animate-pulse rounded-lg bg-muted" />
    </div>
  );
}
