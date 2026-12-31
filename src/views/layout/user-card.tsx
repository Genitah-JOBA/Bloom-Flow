import Link from "next/link";
import { LogOut } from "lucide-react";
import { signOut } from "@/server/controllers/auth.actions";

export type UserSummary = { name: string; email: string; roleLabel: string };

export function initials(name: string) {
  return name
    .split(/[\s.@_-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]!.toUpperCase())
    .join("");
}

/** Carte de l'utilisateur connecté, en bas de la barre latérale (fond Espresso). */
export function UserCard({ user }: { user: UserSummary }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-chocolat bg-card p-3">
      <Link
        href="/profil"
        title="Mon profil"
        className="flex min-w-0 flex-1 items-center gap-3 rounded-md outline-none hover:opacity-90 focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span
          aria-hidden
          className="grid size-10 shrink-0 place-items-center rounded-full bg-brand font-heading text-sm font-bold text-espresso"
        >
          {initials(user.name)}
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-sm font-semibold text-heading" title={user.email}>
            {user.name}
          </p>
          <p className="type-small truncate text-muted-foreground">{user.roleLabel}</p>
        </div>
      </Link>
      <form action={signOut}>
        <button
          type="submit"
          aria-label="Se déconnecter"
          title="Se déconnecter"
          className="grid size-10 place-items-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-chocolat hover:text-heading focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <LogOut aria-hidden className="size-[18px]" />
        </button>
      </form>
    </div>
  );
}
