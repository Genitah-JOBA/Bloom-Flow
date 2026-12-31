import { Suspense } from "react";
import { redirect } from "next/navigation";
import { loadCurrentUser } from "@/server/controllers/session.loaders";
import { homePathFor } from "@/shared/permissions";

/** Pas d'accueil : chacun arrive sur son premier écran (tableau de bord, sinon transactions). */
export default function RootPage() {
  return (
    <Suspense fallback={<div aria-hidden className="h-40 animate-pulse rounded-lg bg-muted" />}>
      <ToHome />
    </Suspense>
  );
}

async function ToHome(): Promise<null> {
  const user = await loadCurrentUser();
  redirect(homePathFor(user.role));
}
