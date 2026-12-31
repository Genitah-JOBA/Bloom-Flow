"use server";

import { markNotificationsRead } from "@/server/models/notification.model";
import { requirePermission } from "@/server/services/session.service";
import { isUuid, refreshApp } from "./form";

/** Controller « notifications » : marquer une notification (champ id) ou toutes comme lues. */
export async function markNotificationReadAction(formData: FormData): Promise<void> {
  await requirePermission("expenses.submit");
  const id = formData.get("id");
  if (id != null && !isUuid(id)) return;
  await markNotificationsRead(id ?? undefined);
  refreshApp();
}
