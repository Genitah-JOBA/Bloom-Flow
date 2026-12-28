import type { ReactNode } from "react";
import { Logo } from "@/components/bloomflow/logo";

/** Mise en page des écrans d'authentification : panneau Espresso + formulaire sur fond crème. */
export function AuthShell({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid flex-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="dark flex flex-col justify-between gap-10 bg-background px-8 py-10 sm:px-12 lg:py-14">
        <Logo size="lg" withTagline />
        <div className="hidden max-w-sm lg:block">
          <p className="type-h2 text-heading">
            Votre trésorerie, en toute <span className="type-script text-[1.15em] font-normal">clarté</span>.
          </p>
          <p className="type-body mt-4 text-muted-foreground">
            Caisse, banque et Mobile Money réunis ; dépenses validées par le Directeur financier ; devis et factures
            conformes.
          </p>
        </div>
        <p className="type-small hidden text-muted-foreground lg:block">Portail interne · Oddity in Bloom</p>
      </aside>

      <main className="flex items-center justify-center px-6 py-12 sm:px-12">
        <div className="w-full max-w-sm">
          <h1 className="type-h1">{title}</h1>
          {description && <div className="type-body mt-2 text-muted-foreground">{description}</div>}
          <div className="mt-8">{children}</div>
        </div>
      </main>
    </div>
  );
}
