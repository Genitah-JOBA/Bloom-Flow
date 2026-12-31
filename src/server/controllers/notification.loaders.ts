import "server-only";
import { listMyNotifications } from "@/server/models/notification.model";
import { requirePermission } from "@/server/services/session.service";
import { can } from "@/shared/permissions";

/** Notifications de l'utilisateur connecté (cadres uniquement). */
export async function loadNotifications() {
  const user = await requirePermission("expenses.submit");
  const notifications = await listMyNotifications();
  return { notifications, canApprove: can(user.role, "expenses.approve") };
}
