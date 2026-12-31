import "server-only";
import { createClient } from "@/server/db/supabase";
import type { AppNotification } from "@/shared/types/domain";
import { failure, success, type Result } from "./result";

/**
 * Model « notifications » : chaque utilisateur ne lit que les siennes (RLS).
 * Elles sont créées par la base (trigger) ; l'API ne peut que les marquer comme lues.
 */

export const NOTIFICATIONS_LIMIT = 100;

export async function listMyNotifications(): Promise<AppNotification[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(NOTIFICATIONS_LIMIT);
  return (data ?? []).map((n) => ({ ...n, amount: n.amount == null ? null : Number(n.amount) }));
}

export async function countMyUnreadNotifications(): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  return count ?? 0;
}

/** Marque comme lue une notification, ou toutes (id absent). */
export async function markNotificationsRead(id?: string): Promise<Result> {
  const supabase = await createClient();
  let query = supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
  if (id) query = query.eq("id", id);
  const { error } = await query;
  return error ? failure(error) : success(null);
}
