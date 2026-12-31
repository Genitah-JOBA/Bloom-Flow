"use client";

import { useState } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Menu, X } from "lucide-react";
import { Logo } from "@/views/brand/logo";
import type { NavBadges, NavItem } from "./nav";
import { NavLinks } from "./nav-links";
import { UserCard, type UserSummary } from "./user-card";
import { CountBubble } from "./count-bubble";

/** Navigation du téléphone : panneau Espresso qui glisse depuis la gauche. */
export function MobileMenu({
  items,
  badges,
  user,
  alertCount,
}: {
  items: NavItem[];
  badges: NavBadges;
  user: UserSummary;
  alertCount: number;
}) {
  const [open, setOpen] = useState(false);
  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger
        aria-label={alertCount ? `Ouvrir le menu (${alertCount} à traiter)` : "Ouvrir le menu"}
        className="relative grid size-11 place-items-center rounded-md text-foreground transition-colors outline-none hover:bg-card focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Menu aria-hidden className="size-6" />
        {alertCount > 0 && <CountBubble count={alertCount} />}
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-espresso/60 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <DialogPrimitive.Content className="dark fixed inset-y-0 left-0 z-50 flex w-[min(20rem,calc(100%-3rem))] flex-col gap-5 border-r border-chocolat bg-background px-3 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] text-foreground outline-none sm:w-80 data-[state=open]:animate-in data-[state=open]:slide-in-from-left data-[state=closed]:animate-out data-[state=closed]:slide-out-to-left">
          <div className="flex items-center justify-between gap-4 px-2">
            <Logo size="md" />
            <DialogPrimitive.Close
              aria-label="Fermer le menu"
              className="grid size-11 place-items-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-card hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <X aria-hidden className="size-5" />
            </DialogPrimitive.Close>
          </div>
          <DialogPrimitive.Title className="sr-only">Navigation principale</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">Choisissez une page de BloomFlow.</DialogPrimitive.Description>
          <nav aria-label="Navigation principale" className="min-h-0 flex-1 overflow-y-auto">
            <NavLinks items={items} badges={badges} onNavigate={() => setOpen(false)} />
          </nav>
          <UserCard user={user} />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
