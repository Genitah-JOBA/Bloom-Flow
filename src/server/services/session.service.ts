import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { findProfile } from "@/server/models/profile.model";
import { currentUserId } from "@/server/services/auth.service";
import { can, type Permission } from "@/shared/permissions";
import type { CurrentUser } from "@/shared/types/domain";

/**
 * Session et contrôle d'accès. Tout controller protégé passe par requireUser() /
 * requirePermission() : le proxy ne fait qu'une vérification optimiste.
 *
 * Avec Cache Components, ces fonctions lisent les cookies : les pages les appellent
 * (via les loaders) dans un composant placé sous un <Suspense>.
 */

/** Utilisateur connecté (profil BloomFlow), ou null. Mis en cache pour la durée de la requête. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const userId = await currentUserId();
  return userId ? findProfile(userId) : null;
});

/** Exige un utilisateur connecté ET actif. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion");
  if (!user.isActive) redirect("/compte-inactif");
  return user;
}

/** Exige une permission de la matrice RBAC ; sinon, page « Accès refusé ». */
export async function requirePermission(permission: Permission): Promise<CurrentUser> {
  const user = await requireUser();
  if (!can(user.role, permission)) redirect("/acces-refuse");
  return user;
}
