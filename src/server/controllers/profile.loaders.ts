import "server-only";
import { findProfileDetails } from "@/server/models/profile.model";
import { requireUser } from "@/server/services/session.service";

/** Loader de « Mon profil » : utilisateur connecté et sa fiche personnelle. */
export async function loadMyProfile() {
  const user = await requireUser();
  const details = await findProfileDetails(user.id);
  return { user, details };
}
