import "server-only";
import { cache } from "react";
import { createClient } from "@/server/db/supabase";
import type { TablesUpdate } from "@/shared/types/database.types";
import type { CurrentUser, Profile, ProfileSummary } from "@/shared/types/domain";
import { failure, success, type Result } from "./result";

/** Model « profils » (utilisateurs BloomFlow, rôle et statut). */

export async function findProfile(id: string): Promise<CurrentUser | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, is_active")
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  return { id: data.id, email: data.email, fullName: data.full_name, role: data.role, isActive: data.is_active };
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

export async function updateProfile(id: string, changes: TablesUpdate<"profiles">): Promise<Result> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").update(changes).eq("id", id).select("id");
  if (error) return failure(error);
  if (!data?.length) return failure("Utilisateur introuvable.");
  return success(null);
}
