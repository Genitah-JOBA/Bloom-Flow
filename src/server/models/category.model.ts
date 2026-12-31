import "server-only";
import { cache } from "react";
import { createClient } from "@/server/db/supabase";
import type { CategoryType, TablesInsert, TablesUpdate } from "@/shared/types/database.types";
import type { Category } from "@/shared/types/domain";
import { failure, success, type Result } from "./result";

/** Model « catégories » d'entrées et de dépenses. */

export const listCategories = cache(
  async ({ type, includeArchived = false }: { type?: CategoryType; includeArchived?: boolean } = {}): Promise<Category[]> => {
    const supabase = await createClient();
    let query = supabase.from("categories").select("*").order("type").order("name");
    if (type) query = query.eq("type", type);
    if (!includeArchived) query = query.eq("is_archived", false);
    const { data } = await query;
    return data ?? [];
  },
);

export async function insertCategory(values: TablesInsert<"categories">): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.from("categories").insert(values);
  return error ? failure(error) : success(null);
}

export async function updateCategory(id: string, changes: TablesUpdate<"categories">): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.from("categories").update(changes).eq("id", id);
  return error ? failure(error) : success(null);
}
