import Link from "next/link";
import type { ReactNode } from "react";
import { NAV_ITEMS } from "@/components/admin/nav";
import { NAV_ICONS } from "@/components/admin/nav-icons";
import { PersonName } from "@/components/portal/avatar";
import { Feed } from "@/components/portal/feed/feed";
import { IChevronRight, IShield } from "@/components/portal/icons";
import { StoriesBar } from "@/components/portal/stories";
import { requireStaff } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { fetchPosts } from "@/lib/portal/feed-shared";
import { getPortalPeople } from "@/lib/portal/people";
import { STORY_SELECT } from "@/lib/portal/stories-shared";
import { displayName, formatDate, isOnline } from "@/lib/portal/shared";
import { createClient } from "@/lib/supabase/server";

const TZ = "Asia/Jakarta";

function todayParts(now: Date) {
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now).split("-").map(Number);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(now));
  return { y, m, d, hour };
}

function greeting(hour: number) {
  if (hour < 11) return "Selamat pagi";
  if (hour < 15) return "Selamat siang";
  if (hour < 18) return "Selamat sore";
  return "Selamat malam";
}

function SideCard({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="card-float rounded-[24px] p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-silver-500">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export default async function PortalHome({ searchParams }: PageProps<"/admin">) {
  const me = await requireStaff();
  const { error } = await searchParams;
  const supabase = await createClient();
  const now = new Date();
  const nowIso = now.toISOString();

  const [people, feed, { data: stories }, { data: views }, { data: dates }] = await Promise.all([
    getPortalPeople(),
    fetchPosts(supabase),
    supabase.from("portal_stories").select(STORY_SELECT).gt("expires_at", nowIso).order("created_at"),
    supabase.from("portal_story_views").select("story_id").eq("viewer_id", me.id),
    supabase.from("profiles").select("id, birth_date, join_date").eq("is_active", true),
  ]);

  const { y, m, d, hour } = todayParts(now);
  const firstName = displayName(me).split(" ")[0];
  const byId = new Map(people.map((p) => [p.id, p]));
  const online = people.filter((p) => p.id !== me.id && isOnline(p.lastSeen, now.getTime()));
  const birthdays = (dates ?? [])
    .filter((p) => p.birth_date && Number(p.birth_date.slice(5, 7)) === m && byId.has(p.id))
    .map((p) => ({ person: byId.get(p.id)!, day: Number(p.birth_date!.slice(8, 10)) }))
    .sort((a, b) => a.day - b.day);
  const newcomerSince = new Date(Date.UTC(y, m - 1, d - 90)).toISOString().slice(0, 10);
  const newcomers = (dates ?? [])
    .filter((p) => p.join_date && p.join_date >= newcomerSince && byId.has(p.id))
    .sort((a, b) => b.join_date!.localeCompare(a.join_date!))
    .slice(0, 5)
    .map((p) => ({ person: byId.get(p.id)!, joined: p.join_date! }));
  const modules = NAV_ITEMS.filter(
    (item) => (item.group === "Operasional" || item.group === "Website") && item.ready !== false && can(me, item.permission),
  ).slice(0, 6);
  const monthName = new Intl.DateTimeFormat("id-ID", { month: "long", timeZone: TZ }).format(now);

  return (
    <div className="mx-auto grid max-w-6xl gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-5">
        {error === "forbidden" && (
          <p className="flex items-center gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-100">
            <IShield className="h-4 w-4 shrink-0" />
            Anda belum punya akses ke halaman itu. Hubungi Founder atau Co-Founder jika perlu.
          </p>
        )}
        {error === "owner-only" && (
          <p className="flex items-center gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-100">
            <IShield className="h-4 w-4 shrink-0" />
            Halaman itu khusus Founder dan Co-Founder.
          </p>
        )}

        <div data-reveal className="px-1">
          <p className="text-sm font-medium text-silver-600">
            {greeting(hour)}, {formatDate(nowIso, { weekday: "long", day: "numeric", month: "long", timeZone: TZ })}
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-ink-900">
            Halo, <span className="text-gradient-brand">{firstName}</span>
          </h1>
        </div>

        <StoriesBar initialStories={stories ?? []} initialSeen={(views ?? []).map((v) => v.story_id)} />
        <Feed initialPinned={feed.pinned} initialPosts={feed.posts} />
      </div>

      <aside className="hidden space-y-5 xl:block">
        <div className="sticky top-24 space-y-5">
          <SideCard
            title={`Online · ${online.length}`}
            action={
              <Link href="/admin/people" className="text-xs font-semibold text-brand-700 hover:underline">
                Semua
              </Link>
            }
          >
            {online.length === 0 ? (
              <p className="text-sm text-silver-500">Belum ada rekan lain yang online.</p>
            ) : (
              <ul className="space-y-3">
                {online.slice(0, 8).map((p) => (
                  <li key={p.id}>
                    <PersonName person={p} size="sm" />
                  </li>
                ))}
              </ul>
            )}
          </SideCard>

          <SideCard title={`Ulang tahun ${monthName}`}>
            {birthdays.length === 0 ? (
              <p className="text-sm text-silver-500">Tidak ada yang berulang tahun bulan ini.</p>
            ) : (
              <ul className="space-y-3">
                {birthdays.map(({ person, day }) => (
                  <li key={person.id} className="flex items-center gap-3">
                    <PersonName person={person} size="sm" subtitle={day === d ? "Hari ini! 🎂" : `${day} ${monthName}`} />
                    {day === d && <span className="ml-auto text-xl">🎉</span>}
                  </li>
                ))}
              </ul>
            )}
          </SideCard>

          {newcomers.length > 0 && (
            <SideCard title="Rekan baru">
              <ul className="space-y-3">
                {newcomers.map(({ person, joined }) => (
                  <li key={person.id}>
                    <PersonName person={person} size="sm" subtitle={`Bergabung ${formatDate(joined, { day: "numeric", month: "short" })}`} />
                  </li>
                ))}
              </ul>
            </SideCard>
          )}

          {modules.length > 0 && (
            <SideCard title="Menu kerja">
              <ul className="space-y-1">
                {modules.map((item) => {
                  const Icon = NAV_ICONS[item.icon];
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className="flex items-center gap-3 rounded-xl px-2 py-2 text-sm font-medium text-ink-800 transition hover:bg-silver-100"
                      >
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-silver-100 text-ink-800">
                          <Icon className="h-4 w-4" />
                        </span>
                        {item.label}
                        <IChevronRight className="ml-auto h-4 w-4 text-silver-400" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </SideCard>
          )}

          <p className="px-2 text-xs text-silver-500">b&apos;OrderLink Company Portal · {y}</p>
        </div>
      </aside>
    </div>
  );
}
