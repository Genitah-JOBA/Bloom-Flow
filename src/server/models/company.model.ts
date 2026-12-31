import "server-only";
import { createClient } from "@/server/db/supabase";
import type { TablesUpdate } from "@/shared/types/database.types";
import type { CompanySettings } from "@/shared/types/domain";
import { failure, success, type Result } from "./result";

/** Model « entreprise » : mentions légales d'Oddity in Bloom (ligne unique). */

export async function findCompany(): Promise<CompanySettings | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("company_settings").select("*").limit(1).maybeSingle();
  return data;
}

export async function updateCompany(changes: TablesUpdate<"company_settings">): Promise<Result> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("company_settings").update(changes).eq("singleton", true).select("id");
  if (error) return failure(error);
  if (!data?.length) return failure("La fiche de l'entreprise est introuvable : exécutez la migration de la phase 3.");
  return success(null);
}
