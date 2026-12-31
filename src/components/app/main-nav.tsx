import { requireUser } from "@/lib/auth/dal";
import { can, ROLE_LABELS } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { MobileMenu } from "./mobile-menu";
import { NAV_ITEMS, type NavBadges } from "./nav";
import { NavLinks } from "./nav-links";
import { UserCard, type UserSummary } from "./user-card";

/** Liens autorisés, compteurs et identité de l'utilisateur connecté. */
async function navData() {
  const user = await requireUser();
  const items = NAV_ITEMS.filter((item) => !item.anyOf || item.anyOf.some((p) => can(user.role, p)));
  const supabase = await createClient();

  const expenses = () => supabase.from("transactions").select("id", { count: "exact", head: true }).eq("type", "expense");
  const [pending, missing] = await Promise.all([
    can(user.role, "expenses.approve") ? expenses().eq("status", "pending_approval") : null,
    can(user.role, "expenses.submit")
      ? expenses().eq("status", "approved").is("receipt_path", null).is("reverses_id", null).eq("created_by", user.id)
      : null,
  ]);

  const badges: NavBadges = {};
  if (pending?.count) {
    badges["/validation"] = { count: pending.count, label: pending.count > 1 ? "demandes en attente" : "demande en attente", tone: "brand" };
  }
  if (missing?.count) {
    badges["/depenses"] = { count: missing.count, label: missing.count > 1 ? "justificatifs manquants" : "justificatif manquant", tone: "warning" };
  }

  const summary: UserSummary = {
    name: user.fullName || user.email,
    email: user.email,
    roleLabel: ROLE_LABELS[user.role],
  };
  return { items, badges, summary };
}

/** Barre latérale (grand écran) : navigation par sections, puis l'utilisateur. Lit la session : sous <Suspense>. */
export async function SidebarNav() {
  const { items, badges, summary } = await navData();
  return (
    <>
      <nav aria-label="Navigation principale" className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
        <NavLinks items={items} badges={badges} />
      </nav>
      <UserCard user={summary} />
    </>
  );
}

/** Menu du téléphone : bouton qui ouvre la navigation sur le côté. Lit la session : sous <Suspense>. */
export async function MobileNav() {
  const { items, badges, summary } = await navData();
  const total = Object.values(badges).reduce((n, b) => n + (b?.count ?? 0), 0);
  return <MobileMenu items={items} badges={badges} user={summary} alertCount={total} />;
}

export function MainNavSkeleton() {
  return (
    <div aria-hidden className="grid flex-1 content-start gap-2">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="h-11 animate-pulse rounded-md bg-card" />
      ))}
    </div>
  );
}
