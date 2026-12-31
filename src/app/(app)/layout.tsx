import { Suspense, type ReactNode } from "react";
import { Logo } from "@/views/brand/logo";
import Link from "next/link";
import { MainNavSkeleton, MobileNav, SidebarNav } from "@/views/layout/main-nav";
import { SetupNotice } from "@/views/auth/setup-notice";
import { loadNavigation } from "@/server/controllers/session.loaders";
import { loadProfileReminder } from "@/server/controllers/profile.loaders";
import { ProfileReminder } from "@/views/profile/profile-reminder";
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
      <aside className="dark sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-7 border-r border-chocolat bg-background px-3 py-6 lg:flex xl:w-72 xl:gap-8 xl:px-4 xl:py-7">
        <Link href="/" aria-label="BloomFlow, accueil" className="w-fit rounded-md px-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <Logo size="md" />
        </Link>
        <Suspense fallback={<MainNavSkeleton />}>
          <Sidebar />
        </Suspense>
      </aside>

      {/* Téléphone et tablette : barre du haut + menu latéral */}
      <header className="dark sticky top-0 z-40 flex min-h-16 items-center justify-between gap-3 border-b border-chocolat bg-background px-3 pt-[env(safe-area-inset-top)] sm:px-6 lg:hidden">
        <Link href="/" aria-label="BloomFlow, accueil" className="rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <Logo size="sm" />
        </Link>
        <Suspense fallback={<div aria-hidden className="h-11 w-24 animate-pulse rounded-md bg-card" />}>
          <Mobile />
        </Suspense>
      </header>

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10 xl:px-10">
        <Suspense fallback={null}>
          <Reminder />
        </Suspense>
        {children}
      </main>
    </div>
  );
}

// La navigation lit la session (via le controller) : rendue sous <Suspense>.
async function Sidebar() {
  return <SidebarNav data={await loadNavigation()} />;
}

async function Reminder() {
  const reminder = await loadProfileReminder();
  return reminder ? <ProfileReminder {...reminder} /> : null;
}

async function Mobile() {
  return <MobileNav data={await loadNavigation()} />;
}
