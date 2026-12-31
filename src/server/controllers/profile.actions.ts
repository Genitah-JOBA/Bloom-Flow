"use server";

import { saveProfileDetails } from "@/server/models/profile.model";
import { requireUser } from "@/server/services/session.service";
import type { FormState } from "@/shared/validation/auth";
import { profileSchema } from "@/shared/validation/profile";
import { failed, formInput, invalid, refreshApp } from "./form";

/** Enregistre la fiche de l'utilisateur connecté (et met à jour son nom affiché). */
export async function updateMyProfileAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = profileSchema.safeParse(formInput(formData));
  if (!parsed.success) return invalid(parsed.error, formData);
  const result = await saveProfileDetails(user.id, parsed.data);
  if (!result.ok) return failed(result.message, formData);
  refreshApp();
  return { ok: true, message: "Profil enregistré." };
}
