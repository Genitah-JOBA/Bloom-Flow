import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { UserRole } from "@/lib/supabase/database.types";
import { can, type Permission } from "./permissions";

/**
 * Couche d'accès aux données (DAL) pour l'authentification.
 * Toute page ou Server Action protégée passe par requireUser() / requirePermission() :
 * le proxy ne fait qu'une vérification optimiste.
 *
 * Avec Cache Components, ces fonctions lisent les cookies : appelez-les dans un
 * composant placé sous un <Suspense>.
 */

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
};

/** Utilisateur connecté (profil BloomFlow), ou null. Mis en cache pour la durée de la requête. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, is_active")
    .eq("id", userId)
    .maybeSingle();
  if (!profile) return null;

  return {
    id: profile.id,
    email: profile.email,
    fullName: profile.full_name,
    role: profile.role,
    isActive: profile.is_active,
  };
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
