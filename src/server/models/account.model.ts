import "server-only";
import { cache } from "react";
import { createClient } from "@/server/db/supabase";
import type { TablesInsert, TablesUpdate } from "@/shared/types/database.types";
import type { Account, AccountLabel } from "@/shared/types/domain";
import { failure, success, type Result } from "./result";

/** Model « comptes » (Caisse, Banque, Mobile Money). La RLS décide de la visibilité des soldes. */

/** Comptes avec soldes (DG, Directeur technique, Directeur financier). */
export const listAccounts = cache(async ({ includeArchived = false } = {}): Promise<Account[]> => {
  const supabase = await createClient();
  let query = supabase.from("accounts").select("*").order("is_archived").order("type").order("name");
  if (!includeArchived) query = query.eq("is_archived", false);
  const { data } = await query;
  return data ?? [];
});

/** Libellés des comptes, sans soldes (tous les rôles actifs). */
export const listAccountLabels = cache(async (): Promise<AccountLabel[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("account_labels").select("*").order("name");
  return data ?? [];
});

export async function findAccountLabel(id: string): Promise<AccountLabel | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("account_labels").select("*").eq("id", id).maybeSingle();
  return data;
}

export async function insertAccount(values: TablesInsert<"accounts">): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.from("accounts").insert(values);
  return error ? failure(error) : success(null);
}

export async function updateAccount(id: string, changes: TablesUpdate<"accounts">): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.from("accounts").update(changes).eq("id", id);
  return error ? failure(error) : success(null);
}
