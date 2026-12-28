import { requireUser } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";
import { NAV_ITEMS } from "./nav";
import { NavLinks } from "./nav-links";

/** Navigation filtrée selon le rôle de l'utilisateur connecté (lit la session : sous <Suspense>). */
export async function MainNav() {
  const user = await requireUser();
  const items = NAV_ITEMS.filter((item) => !item.anyOf || item.anyOf.some((p) => can(user.role, p)));
  return (
    <nav aria-label="Navigation principale">
      <NavLinks items={items} />
    </nav>
  );
}

export function MainNavSkeleton() {
  return (
    <div aria-hidden className="grid gap-2">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="h-11 animate-pulse rounded-md bg-muted" />
      ))}
    </div>
  );
}
