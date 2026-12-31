import "server-only";
import { isAdminClientConfigured } from "@/server/db/supabase-admin";
import { listAllProfiles, listProfileDetails } from "@/server/models/profile.model";
import { listNeverSignedIn } from "@/server/services/auth.service";
import { requirePermission } from "@/server/services/session.service";

/** Loader de l'écran « Utilisateurs et rôles » (Directeur financier). */
export async function loadUsers() {
  const me = await requirePermission("users.manage");
  const [profiles, details, pending] = await Promise.all([listAllProfiles(), listProfileDetails(), listNeverSignedIn()]);
  return { me, profiles, details, neverSignedIn: [...pending], canInvite: isAdminClientConfigured() };
}
