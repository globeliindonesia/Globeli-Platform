import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { getPortalPeople } from "@/lib/portal/people";
import { getViewerPlace, getViewerTimeZone } from "@/lib/portal/viewer-time";
import { avatarUrl, displayName } from "@/lib/portal/shared";
import { createClient } from "@/lib/supabase/server";
import { Sidebar } from "@/components/admin/sidebar";
import { BadgeProvider } from "@/components/portal/badges";
import { PortalHeader } from "@/components/portal/header";
import { IExternal } from "@/components/portal/icons";
import { PortalProvider } from "@/components/portal/portal-context";
import { TimeProvider } from "@/components/portal/time";

export const metadata: Metadata = {
  title: { default: "Beranda", template: "%s · b'OrderLink Company Portal" },
  robots: { index: false, follow: false },
};

export default async function PortalLayout({ children }: LayoutProps<"/admin">) {
  const staff = await requireStaff();
  const supabase = await createClient();
  const [people, { data: counts }, tz, place] = await Promise.all([
    getPortalPeople(),
    supabase.rpc("portal_unread_counts"),
    getViewerTimeZone(),
    getViewerPlace(),
  ]);
  const self = people.find((p) => p.id === staff.id);
  const me = {
    id: staff.id,
    name: displayName(staff),
    email: staff.email,
    code: staff.employee_code,
    avatar: avatarUrl(staff.avatar_path),
    position: staff.positionName,
    positionId: staff.position_id,
    positionOrder: self?.positionOrder ?? 9999,
    rank: staff.rank,
    lastSeen: staff.last_seen_at,
    gender: staff.gender,
    timeZone: staff.timezone,
    isOwner: staff.isOwner,
    isLeader: staff.isLeader,
  };
  const access = { isOwner: staff.isOwner, isLeader: staff.isLeader, permissions: staff.permissions };
  const initial = counts?.[0] ?? { chats: 0, notifications: 0, approvals: 0 };

  return (
    <PortalProvider me={me} people={people}>
      <TimeProvider initialTz={tz} savedTz={staff.timezone} place={place} serverNow={new Date().getTime()}>
      <BadgeProvider initial={initial}>
        <div className="surface-silver flex min-h-screen">
          <aside className="sticky top-0 hidden h-screen w-64 shrink-0 p-3 md:block">
            <div className="card-float flex h-full flex-col rounded-[28px] p-4">
              <Link href="/admin" className="mb-6 block px-2 pt-2">
                <Image
                  src="/brand/logo-wordmark-header.png"
                  alt="b'OrderLink"
                  width={1200}
                  height={193}
                  priority
                  className="h-6 w-auto"
                />
                <span className="mt-3 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.35em] text-silver-500">
                  <span className="h-px w-5 bg-gradient-to-r from-brand-400 to-brand-600" />
                  Company Portal
                </span>
              </Link>
              <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-4" data-lenis-prevent>
                <Sidebar access={access} />
              </div>
              <Link
                href="/"
                target="_blank"
                className="mt-2 flex items-center justify-between rounded-2xl bg-silver-100 px-4 py-3 text-xs font-semibold text-ink-800 transition hover:bg-silver-200"
              >
                Lihat website
                <IExternal className="h-4 w-4 text-brand-600" />
              </Link>
            </div>
          </aside>

          <div className="flex min-w-0 flex-1 flex-col">
            <PortalHeader access={access} />
            <main className="flex-1 px-4 py-6 sm:px-8 sm:py-8">{children}</main>
          </div>
        </div>
      </BadgeProvider>
      </TimeProvider>
    </PortalProvider>
  );
}
