import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { NOTIFICATION_PAGE } from "@/lib/portal/shared";
import { NotificationList } from "./notification-list";

export const metadata: Metadata = { title: "Notifikasi" };

export default async function NotificationsPage() {
  const staff = await requireStaff();
  const supabase = await createClient();
  const { data } = await supabase
    .from("portal_notifications")
    .select("*")
    .eq("user_id", staff.id)
    .order("created_at", { ascending: false })
    .limit(NOTIFICATION_PAGE);

  return (
    <div className="mx-auto max-w-3xl">
      <NotificationList initial={data ?? []} />
    </div>
  );
}
