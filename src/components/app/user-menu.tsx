import { requireUser } from "@/lib/auth/dal";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { SignOutButton } from "@/components/auth/sign-out-button";

/** Identité de l'utilisateur connecté + déconnexion (lit la session : sous <Suspense>). */
export async function UserMenu() {
  const user = await requireUser();
  const initials = (user.fullName || user.email)
    .split(/[\s.@_-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]!.toUpperCase())
    .join("");
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden className="grid size-9 place-items-center rounded-full bg-primary text-[13px] font-semibold text-primary-foreground">
        {initials}
      </span>
      <div className="hidden leading-tight sm:block">
        <p className="text-sm font-semibold text-foreground">{user.fullName || user.email}</p>
        <p className="type-small text-muted-foreground">{ROLE_LABELS[user.role]}</p>
      </div>
      <SignOutButton />
    </div>
  );
}
