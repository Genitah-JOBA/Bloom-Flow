import type { ReactNode } from "react";
import { Landmark, ShieldCheck, Wallet, type LucideIcon } from "lucide-react";
import { Logo } from "@/components/bloomflow/logo";
import { cn } from "@/lib/utils";

/**
 * Les deux anneaux de la marque en très grand, comme motif d'arrière-plan.
 * Traits pleins, couleurs de la charte, aucun dégradé.
 */
function RingsMotif({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 640 400" fill="none" aria-hidden className={cn("pointer-events-none absolute", className)}>
      <circle cx="220" cy="200" r="170" stroke="#4a2c1d" strokeWidth="28" />
      <circle cx="420" cy="200" r="170" stroke="#9a5f2e" strokeWidth="28" />
    </svg>
  );
}

const FEATURES: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Wallet, title: "Tous vos comptes", text: "Caisse, banque et Mobile Money, avec leurs soldes à jour." },
  { icon: ShieldCheck, title: "Dépenses validées", text: "Chaque sortie passe par le Directeur financier." },
  { icon: Landmark, title: "Devis et factures", text: "Numérotés et conformes, prêts à envoyer." },
];

/**
 * Mise en page des écrans d'authentification.
 * Grand écran : panneau Espresso (marque) à gauche, formulaire sur fond Crème à droite.
 * Téléphone : bandeau Espresso compact, puis le formulaire.
 */
export function AuthShell({
  overline = "Portail interne",
  title,
  description,
  icon,
  footer,
  children,
}: {
  overline?: string;
  title: string;
  description?: ReactNode;
  /** Pictogramme d'état (ex. compte en attente), affiché au-dessus du titre. */
  icon?: ReactNode;
  /** Ligne d'aide sous la carte. */
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex h-dvh flex-col overflow-hidden lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]">
      {/* Bandeau de marque */}
      <aside className="dark relative isolate flex shrink-0 flex-col overflow-hidden bg-background px-6 py-6 sm:px-10 lg:justify-between lg:px-14 lg:py-12">
        <RingsMotif className="-right-24 -bottom-16 -z-10 w-[22rem] opacity-60 lg:-right-48 lg:-bottom-36 lg:w-[30rem] lg:opacity-100" />

        <Logo size="md" className="lg:hidden" />
        <Logo size="lg" withTagline className="auth-fit hidden lg:inline-flex" />

        <div className="auth-fit hidden max-w-md lg:block">
          <p className="type-overline">Oddity in Bloom</p>
          <p className="mt-4 font-heading text-[2.5rem] leading-[1.2] font-bold text-heading">
            Votre trésorerie, en toute <span className="type-script text-[1.1em]">clarté</span>.
          </p>
          <ul className="mt-10 grid gap-6">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-md border border-chocolat bg-card text-brand">
                  <Icon aria-hidden className="size-5" />
                </span>
                <span>
                  <span className="type-body-strong block text-heading">{title}</span>
                  <span className="type-body text-muted-foreground">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="type-small hidden text-muted-foreground lg:block">Accès réservé aux collaborateurs.</p>
      </aside>

      {/* Formulaire */}
      <main className="flex min-h-0 flex-1 flex-col items-center justify-start overflow-y-auto bg-card px-4 py-4 sm:px-10 sm:py-8 lg:justify-center lg:py-6">
        <div className="auth-fit w-full max-w-xl">
          <div className="rounded-xl border border-sable bg-background px-6 py-8 sm:px-12 sm:py-11">
            {icon && <div className="mb-6">{icon}</div>}
            <p className="type-overline text-[0.9375rem]">{overline}</p>
            <h1 className="type-h1 mt-3 text-heading sm:text-[2.5rem] sm:leading-[3rem]">{title}</h1>
            {description && <div className="mt-3 text-base leading-relaxed text-muted-foreground sm:text-lg">{description}</div>}
            <div className="mt-8">{children}</div>
          </div>
          {footer && <div className="mt-5 px-2 text-center text-[0.9375rem] text-muted-foreground">{footer}</div>}
        </div>
      </main>
    </div>
  );
}

/** Pictogramme d'état des écrans d'authentification. */
export function AuthIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="grid size-12 place-items-center rounded-full bg-sable text-chocolat">
      <Icon aria-hidden className="size-6" />
    </span>
  );
}
