import "server-only";
import { createClient } from "@/server/db/supabase";
import type { TablesInsert, TablesUpdate } from "@/shared/types/database.types";
import type { Client } from "@/shared/types/domain";
import { failure, likePattern, success, type Result } from "./result";

/** Model « clients » (entreprises et particuliers). La RLS le réserve au Directeur financier. */

export async function listClients(q?: string): Promise<(Client & { documents: number })[]> {
  const supabase = await createClient();
  let query = supabase.from("clients").select("*").order("name");
  if (q) {
    const p = likePattern(q);
    query = query.or(`name.ilike.${p},contact_name.ilike.${p},email.ilike.${p},nif.ilike.${p},cin.ilike.${p}`);
  }
  const [{ data }, { data: docs }] = await Promise.all([query, supabase.from("invoices").select("client_id")]);
  const counts = new Map<string, number>();
  for (const d of docs ?? []) counts.set(d.client_id, (counts.get(d.client_id) ?? 0) + 1);
  return (data ?? []).map((c) => ({ ...c, documents: counts.get(c.id) ?? 0 }));
}

export async function findClient(id: string): Promise<Client | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("clients").select("*").eq("id", id).maybeSingle();
  return data;
}

export async function insertClient(values: TablesInsert<"clients">): Promise<Result<string>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("clients").insert(values).select("id").single();
  return error || !data ? failure(error) : success(data.id);
}

export async function updateClient(id: string, changes: TablesUpdate<"clients">): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.from("clients").update(changes).eq("id", id);
  return error ? failure(error) : success(null);
}

export async function deleteClient(id: string): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.from("clients").delete().eq("id", id);
  return error ? failure(error) : success(null);
}
