import "server-only";
import { cache } from "react";
import { createClient } from "@/server/db/supabase";
import type { TablesUpdate } from "@/shared/types/database.types";
import type { CurrentUser, Profile, ProfileDetails, ProfileSummary } from "@/shared/types/domain";
import { failure, success, type Result } from "./result";

/** Model « profils » (utilisateurs BloomFlow, rôle et statut). */

export async function findProfile(id: string): Promise<CurrentUser | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    // « * » : reste compatible avant la migration 000800 (colonnes d'échéance absentes).
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  return {
    id: data.id,
    email: data.email,
    fullName: data.full_name,
    role: data.role,
    isActive: data.is_active,
    profileDueAt: data.profile_due_at ?? null,
    autoDeactivated: Boolean(data.auto_deactivated_at),
  };
}

/** Désactive son propre compte si l'échéance de la fiche est passée et la fiche incomplète. */
export async function enforceMyProfileDeadline(): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("enforce_my_profile_deadline");
  return !error && data === true;
}

/** Fiche personnelle complète (nom, CIN/passeport, téléphone, adresse) ? */
export function isProfileComplete(d: ProfileDetails): boolean {
  return [d.last_name, d.id_document, d.phone, d.address].every((v) => Boolean(v && v.trim()));
}

/** Profils visibles (tous pour le Directeur financier et l'Investisseur, le sien pour les autres). */
export const listProfiles = cache(async (): Promise<ProfileSummary[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, full_name, email, is_active").order("full_name");
  return (data ?? []).map((p) => ({ id: p.id, name: p.full_name || p.email, isActive: p.is_active }));
});

/** Tous les profils, complets (écran « Utilisateurs », Directeur financier). */
export async function listAllProfiles(): Promise<Profile[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").order("is_active", { ascending: false }).order("full_name");
  return data ?? [];
}

const DETAIL_COLUMNS = "id, last_name, first_name, id_document, phone, address";
const EMPTY_DETAILS: ProfileDetails = { last_name: null, first_name: null, id_document: null, phone: null, address: null };

/** Informations personnelles d'un collaborateur (lui-même ou Directeur financier, RLS). */
export async function findProfileDetails(id: string): Promise<ProfileDetails> {
  const supabase = await createClient();
  const { data } = await supabase.from("profile_details").select(DETAIL_COLUMNS).eq("id", id).maybeSingle();
  return data ? { last_name: data.last_name, first_name: data.first_name, id_document: data.id_document, phone: data.phone, address: data.address } : EMPTY_DETAILS;
}

/** Toutes les fiches visibles, indexées par identifiant (Directeur financier : toutes). */
export async function listProfileDetails(): Promise<Record<string, ProfileDetails>> {
  const supabase = await createClient();
  const { data } = await supabase.from("profile_details").select(DETAIL_COLUMNS);
  return Object.fromEntries((data ?? []).map(({ id, ...d }) => [id, d]));
}

/** Crée ou met à jour la fiche, et aligne le nom affiché (« Prénom Nom ») sur le profil. */
export async function saveProfileDetails(id: string, details: ProfileDetails): Promise<Result> {
  const supabase = await createClient();
  // Pas d'upsert : PostgREST réécrirait aussi « id » (ON CONFLICT DO UPDATE SET id = …),
  // et la base n'accorde pas la modification de l'identifiant. Mise à jour, sinon création.
  const { data: updated, error: updateError } = await supabase.from("profile_details").update(details).eq("id", id).select("id");
  if (updateError) return failure(updateError);
  if (!updated?.length) {
    const { error } = await supabase.from("profile_details").insert({ id, ...details });
    if (error) return failure(error);
  }
  const fullName = [details.first_name, details.last_name].filter(Boolean).join(" ").trim();
  if (fullName) {
    const { error: nameError } = await supabase.from("profiles").update({ full_name: fullName }).eq("id", id);
    if (nameError) return failure(nameError);
  }
  return success(null);
}

export async function updateProfile(id: string, changes: TablesUpdate<"profiles">): Promise<Result> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").update(changes).eq("id", id).select("id");
  if (error) return failure(error);
  if (!data?.length) return failure("Utilisateur introuvable.");
  return success(null);
}
