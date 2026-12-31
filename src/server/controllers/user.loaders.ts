import "server-only";
import { isAdminClientConfigured } from "@/server/db/supabase-admin";
import { listAllProfiles } from "@/server/models/profile.model";
import { listNeverSignedIn } from "@/server/services/auth.service";
import { requirePermission } from "@/server/services/session.service";

/** Loader de l'écran « Utilisateurs et rôles » (Directeur financier). */
export async function loadUsers() {
  const me = await requirePermission("users.manage");
  const [profiles, pending] = await Promise.all([listAllProfiles(), listNeverSignedIn()]);
  return { me, profiles, neverSignedIn: [...pending], canInvite: isAdminClientConfigured() };
}
