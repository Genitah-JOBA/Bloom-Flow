"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  BookUser,
  Building2,
  CheckCheck,
  FileText,
  BookOpen,
  Bell,
  Landmark,
  LayoutDashboard,
  Lock,
  Palette,
  ReceiptText,
  ScrollText,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/shared/utils";
import { NAV_GROUPS, type NavBadges, type NavIcon, type NavItem } from "./nav";

const ICONS: Record<NavIcon, LucideIcon> = {
  guide: BookOpen,
  notifications: Bell,
  dashboard: LayoutDashboard,
  transactions: ArrowLeftRight,
  expenses: ReceiptText,
  approvals: CheckCheck,
  invoices: FileText,
  clients: BookUser,
  accounts: Landmark,
  audit: ScrollText,
  users: Users,
  palette: Palette,
  company: Building2,
};

/**
 * Liens de navigation, regroupés par section (à afficher sur fond Espresso, classe `dark`).
 * L'élément actif : fond Chocolat, filet et pictogramme Caramel.
 */
export function NavLinks({
  items,
  badges = {},
  onNavigate,
}: {
  items: NavItem[];
  badges?: NavBadges;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const groups = NAV_GROUPS.map((g) => ({ name: g, items: items.filter((i) => i.group === g) })).filter((g) => g.items.length);

  return (
    <div className="grid gap-6">
      {groups.map((group) => (
        <section key={group.name} aria-labelledby={`nav-${group.name}`}>
          <h2 id={`nav-${group.name}`} className="mb-2 px-3 font-heading text-[11px] tracking-[0.22em] text-muted-foreground uppercase">
            {group.name}
          </h2>
          <ul className="grid gap-0.5">
            {group.items.map((item) => {
              const Icon = ICONS[item.icon];
              const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              const badge = badges[item.href];
              const base =
                "relative flex min-h-11 items-center gap-3 rounded-md px-3 text-[0.9375rem] font-medium transition-colors";

              if (item.phase) {
                return (
                  <li key={item.href}>
                    <span
                      aria-disabled
                      title={`Livré en phase ${item.phase}`}
                      className={cn(base, "cursor-not-allowed text-muted-foreground/70")}
                    >
                      <Icon aria-hidden className="size-[18px] shrink-0" />
                      <span className="truncate">{item.label}</span>
                      <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium">
                        <Lock aria-hidden className="size-3" />
                        Phase {item.phase}
                      </span>
                    </span>
                  </li>
                );
              }

              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      base,
                      active
                        ? "bg-chocolat text-heading before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-brand"
                        : "text-foreground/80 hover:bg-card hover:text-foreground",
                    )}
                  >
                    <Icon aria-hidden className={cn("size-[18px] shrink-0", active ? "text-brand" : "text-muted-foreground")} />
                    <span className="truncate">{item.label}</span>
                    {badge && badge.count > 0 && (
                      <span
                        className={cn(
                          "ml-auto min-w-6 rounded-full px-1.5 py-0.5 text-center text-xs font-semibold tabular-nums",
                          badge.tone === "brand" ? "bg-brand text-espresso" : "bg-sable text-chocolat",
                        )}
                      >
                        {badge.count}
                        <span className="sr-only"> {badge.label}</span>
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
