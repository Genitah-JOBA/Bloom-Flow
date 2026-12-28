import { Suspense, type ReactNode } from "react";
import { Logo } from "@/components/bloomflow/logo";
import { MainNav, MainNavSkeleton } from "@/components/app/main-nav";
import { UserMenu } from "@/components/app/user-menu";
import { SetupNotice } from "@/components/auth/setup-notice";
import { isSupabaseConfigured } from "@/lib/supabase/config";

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
      <aside className="dark flex shrink-0 flex-col gap-6 bg-background px-4 py-5 lg:sticky lg:top-0 lg:h-dvh lg:w-72 lg:px-5 lg:py-7">
        <div className="px-2">
          <Logo size="md" />
        </div>
        <Suspense fallback={<MainNavSkeleton />}>
          <MainNav />
        </Suspense>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex min-h-16 items-center justify-end border-b px-6">
          <Suspense fallback={<div aria-hidden className="h-9 w-48 animate-pulse rounded-md bg-muted" />}>
            <UserMenu />
          </Suspense>
        </header>
        <main className="flex-1 px-6 py-8 lg:px-10 lg:py-10">{children}</main>
      </div>
    </div>
  );
}
