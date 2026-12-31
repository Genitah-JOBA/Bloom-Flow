import type { Metadata } from "next";
import { Suspense } from "react";
import { loadNotifications } from "@/server/controllers/notification.loaders";
import { EmptyState, PageHeader, TableSkeleton } from "@/views/layout/page-header";
import { MarkAllReadButton, NotificationList } from "@/views/notifications/notification-list";

export const metadata: Metadata = { title: "Notifications" };

export default function NotificationsPage() {
  return (
    <div className="mx-auto grid max-w-4xl gap-8">
      <Suspense fallback={<TableSkeleton rows={5} />}>
        <Notifications />
      </Suspense>
    </div>
  );
}

async function Notifications() {
  const { notifications, canApprove } = await loadNotifications();
  const unread = notifications.filter((n) => !n.read_at).length;

  return (
    <>
      <PageHeader
        overline="Pilotage"
        title="Notifications"
        description="Vous êtes prévenu dès qu'un autre cadre soumet une demande de dépense, et quand le Directeur financier valide ou rejette l'une des vôtres."
        actions={unread > 0 ? <MarkAllReadButton /> : undefined}
      />
      {notifications.length === 0 ? (
        <EmptyState title="Aucune notification">Les nouvelles demandes et les décisions sur les vôtres apparaîtront ici.</EmptyState>
      ) : (
        <NotificationList notifications={notifications} canApprove={canApprove} />
      )}
    </>
  );
}
