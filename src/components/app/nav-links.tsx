"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  BookUser,
  CheckCheck,
  FileText,
  House,
  Landmark,
  LayoutDashboard,
  Palette,
  ReceiptText,
  ScrollText,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { NavIcon, NavItem } from "./nav";

const ICONS: Record<NavIcon, LucideIcon> = {
  home: House,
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
};

export function NavLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <ul className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
      {items.map((item) => {
        const Icon = ICONS[item.icon];
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        const content = (
          <>
            <Icon aria-hidden className="size-[18px] shrink-0" />
            <span className="whitespace-nowrap">{item.label}</span>
            {item.phase && (
              <span className="ml-auto rounded-full border border-border px-2 py-px text-[11px] font-medium text-muted-foreground">
                Phase {item.phase}
              </span>
            )}
          </>
        );
        const base = "flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium";
        return (
          <li key={item.href}>
            {item.phase ? (
              <span aria-disabled className={cn(base, "cursor-not-allowed text-muted-foreground")} title={`Livré en phase ${item.phase}`}>
                {content}
              </span>
            ) : (
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  base,
                  "text-foreground transition-colors hover:bg-accent",
                  active && "bg-secondary text-secondary-foreground hover:bg-secondary",
                )}
              >
                {content}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
