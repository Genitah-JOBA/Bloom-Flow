import "server-only";
import { listAuditEntries } from "@/server/models/audit.model";
import { listProfiles } from "@/server/models/profile.model";
import { requirePermission } from "@/server/services/session.service";
import { auditFiltersSchema } from "@/shared/validation/admin";

const single = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v || undefined);

/** Journal d'audit filtré (Directeur financier). */
export async function loadAuditLog(raw: Record<string, string | string[] | undefined>) {
  await requirePermission("audit.view");
  const filters = auditFiltersSchema.parse(Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, single(v)])));
  const [result, profiles] = await Promise.all([listAuditEntries(filters), listProfiles()]);
  return { filters, ...result, profiles };
}
