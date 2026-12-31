import { Suspense, type ReactNode } from "react";
import { Logo } from "@/views/brand/logo";
import Link from "next/link";
import { MainNavSkeleton, MobileNav, SidebarNav } from "@/views/layout/main-nav";
import { SetupNotice } from "@/views/auth/setup-notice";
import { loadNavigation } from "@/server/controllers/session.loaders";
import { isSupabaseConfigured } from "@/shared/config";

/**
 * Coquille de l'application connectée. Le cadre (logo, structure) est statique ;
 * la navigation et l'utilisateur lisent la session et arrivent en streaming.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  if (!isSupabaseConfigured()) {
    return (
      <main className="mx-auto grid w-full max-w-2xl content-start gap-8 px-6 py-16">
        <Logo size="lg" />
        <SetupNotice />
      </main>
    );
  }

  return (
    <div className="flex flex-1 flex-col lg:flex-row">
      {/* Grand écran : barre latérale fixe */}
      <aside className="dark sticky top-0 hidden h-dvh w-72 shrink-0 flex-col gap-8 border-r border-chocolat bg-background px-4 py-7 lg:flex">
        <Link href="/" aria-label="BloomFlow, accueil" className="w-fit rounded-md px-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <Logo size="md" />
        </Link>
        <Suspense fallback={<MainNavSkeleton />}>
          <Sidebar />
        </Suspense>
      </aside>

      {/* Téléphone et tablette : barre du haut + menu latéral */}
      <header className="dark sticky top-0 z-40 flex h-16 items-center justify-between gap-4 border-b border-chocolat bg-background px-4 sm:px-6 lg:hidden">
        <Link href="/" aria-label="BloomFlow, accueil" className="rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <Logo size="sm" />
        </Link>
        <Suspense fallback={<div aria-hidden className="size-11 animate-pulse rounded-md bg-card" />}>
          <Mobile />
        </Suspense>
      </header>

      <main className="min-w-0 flex-1 px-4 py-8 sm:px-6 lg:px-10 lg:py-10">{children}</main>
    </div>
  );
}

// La navigation lit la session (via le controller) : rendue sous <Suspense>.
async function Sidebar() {
  return <SidebarNav data={await loadNavigation()} />;
}

async function Mobile() {
  return <MobileNav data={await loadNavigation()} />;
}
