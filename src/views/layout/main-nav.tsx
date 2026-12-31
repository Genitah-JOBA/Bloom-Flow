import { can, ROLE_LABELS } from "@/shared/permissions";
import { MobileMenu } from "./mobile-menu";
import { NAV_ITEMS, type NavBadges } from "./nav";
import { NavLinks } from "./nav-links";
import type { CurrentUser } from "@/shared/types/domain";
import { UserCard, type UserSummary } from "./user-card";

/** Données fournies par le controller (loadNavigation). */
export type NavigationData = { user: CurrentUser; pendingApprovals: number; missingReceipts: number; unreadNotifications: number };

/** Liens autorisés, badges et identité, calculés à partir des données du controller. */
function navData({ user, pendingApprovals, missingReceipts, unreadNotifications }: NavigationData) {
  const items = NAV_ITEMS.filter((item) => !item.anyOf || item.anyOf.some((p) => can(user.role, p)));

  const badges: NavBadges = {};
  if (pendingApprovals) {
    badges["/validation"] = { count: pendingApprovals, label: pendingApprovals > 1 ? "demandes en attente" : "demande en attente", tone: "brand" };
  }
  if (unreadNotifications) {
    badges["/notifications"] = {
      count: unreadNotifications,
      label: unreadNotifications > 1 ? "notifications non lues" : "notification non lue",
      tone: "brand",
    };
  }
  if (missingReceipts) {
    badges["/depenses"] = { count: missingReceipts, label: missingReceipts > 1 ? "justificatifs manquants" : "justificatif manquant", tone: "warning" };
  }

  const summary: UserSummary = {
    name: user.fullName || user.email,
    email: user.email,
    roleLabel: ROLE_LABELS[user.role],
  };
  return { items, badges, summary };
}

/** Barre latérale (grand écran) : navigation par sections, puis l'utilisateur. */
export function SidebarNav({ data }: { data: NavigationData }) {
  const { items, badges, summary } = navData(data);
  return (
    <>
      <nav aria-label="Navigation principale" className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
        <NavLinks items={items} badges={badges} />
      </nav>
      <UserCard user={summary} />
    </>
  );
}

/** Menu du téléphone : bouton qui ouvre la navigation sur le côté. */
export function MobileNav({ data }: { data: NavigationData }) {
  const { items, badges, summary } = navData(data);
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
