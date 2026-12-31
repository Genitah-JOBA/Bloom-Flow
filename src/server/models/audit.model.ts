import "server-only";
import { createClient } from "@/server/db/supabase";
import type { AuditEntry, Paginated } from "@/shared/types/domain";
import { listProfiles } from "./profile.model";

/** Model « journal d'audit » : lecture seule (la base n'accepte que des ajouts, par trigger). */

export const AUDIT_PAGE_SIZE = 50;

export type AuditFilters = {
  table?: string;
  action?: "INSERT" | "UPDATE" | "DELETE";
  par?: string;
  du?: string;
  au?: string;
  record?: string;
  page?: number;
};

export async function listAuditEntries(filters: AuditFilters = {}): Promise<Paginated<AuditEntry>> {
  const supabase = await createClient();
  const page = filters.page ?? 1;
  let query = supabase
    .from("audit_logs")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range((page - 1) * AUDIT_PAGE_SIZE, page * AUDIT_PAGE_SIZE - 1);
  if (filters.table) query = query.eq("table_name", filters.table);
  if (filters.action) query = query.eq("action", filters.action);
  if (filters.par) query = query.eq("performed_by", filters.par);
  if (filters.record) query = query.eq("record_id", filters.record);
  // Bornes en heure de Madagascar (UTC+3).
  if (filters.du) query = query.gte("created_at", `${filters.du}T00:00:00+03:00`);
  if (filters.au) query = query.lte("created_at", `${filters.au}T23:59:59.999+03:00`);

  const [{ data, count }, profiles] = await Promise.all([query, listProfiles()]);
  const names = new Map(profiles.map((p) => [p.id, p.name]));
  const rows = (data ?? []).map((r) => ({
    id: r.id,
    table_name: r.table_name,
    record_id: r.record_id,
    action: r.action,
    old_data: (r.old_data as Record<string, unknown> | null) ?? null,
    new_data: (r.new_data as Record<string, unknown> | null) ?? null,
    performed_by: r.performed_by ? { id: r.performed_by, name: names.get(r.performed_by) ?? "Utilisateur supprimé" } : null,
    created_at: r.created_at,
  }));
  const total = count ?? rows.length;
  return { rows, total, page, pageCount: Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE)) };
}
