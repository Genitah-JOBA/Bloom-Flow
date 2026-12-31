import "server-only";
import { findProfileDetails } from "@/server/models/profile.model";
import { requireUser } from "@/server/services/session.service";

/** Loader de « Mon profil » : utilisateur connecté et sa fiche personnelle. */
export async function loadMyProfile() {
  const user = await requireUser();
  const details = await findProfileDetails(user.id);
  return { user, details };
}

/** Bandeau de rappel : null si la fiche est complète (plus d'échéance). */
export async function loadProfileReminder() {
  const user = await requireUser();
  if (!user.profileDueAt) return null;
  const daysLeft = Math.max(0, Math.ceil((Date.parse(user.profileDueAt) - Date.now()) / 86_400_000));
  return { dueAt: user.profileDueAt, daysLeft, enforced: user.role !== "admin" };
}
