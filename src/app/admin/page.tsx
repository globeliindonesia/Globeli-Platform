import Link from "next/link";
import type { ReactNode } from "react";
import { NAV_ITEMS } from "@/components/admin/nav";
import { NAV_ICONS } from "@/components/admin/nav-icons";
import { PersonName } from "@/components/portal/avatar";
import { Feed } from "@/components/portal/feed/feed";
import { HomeHero, OnlineCard } from "@/components/portal/home";
import { IChevronRight, IHash, IShield } from "@/components/portal/icons";
import { StoriesBar } from "@/components/portal/stories";
import { requireStaff } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { fetchPosts, topHashtags } from "@/lib/portal/feed-shared";
import { getPortalPeople } from "@/lib/portal/people";
import { STORY_SELECT } from "@/lib/portal/stories-shared";
import { dayKey, formatDate } from "@/lib/portal/shared";
import { getViewerTimeZone } from "@/lib/portal/viewer-time";
import { createClient } from "@/lib/supabase/server";

const TAG = /^[\p{L}\p{N}_]{2,40}$/u;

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
  const tz = await getViewerTimeZone();
  const { error, tag: tagParam } = await searchParams;
  const tag = typeof tagParam === "string" && TAG.test(tagParam) ? tagParam.toLowerCase() : null;
  const supabase = await createClient();
  const now = new Date();
  const nowIso = now.toISOString();
  const since = new Date(now.getTime() - 14 * 86_400_000).toISOString();

  const [people, feed, { data: stories }, { data: views }, { data: dates }, { data: recent }] = await Promise.all([
    getPortalPeople(),
    fetchPosts(supabase, { tag }),
    supabase.from("portal_stories").select(STORY_SELECT).gt("expires_at", nowIso).order("created_at"),
    supabase.from("portal_story_views").select("story_id").eq("viewer_id", me.id),
    supabase.from("profiles").select("id, birth_date, join_date").eq("is_active", true),
    supabase.from("portal_posts").select("body").gte("created_at", since).like("body", "%#%").limit(300),
  ]);

  const [y, m, d] = dayKey(now, tz).split("-").map(Number);
  const byId = new Map(people.map((p) => [p.id, p]));
  const trending = topHashtags((recent ?? []).map((r) => r.body));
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
  const monthName = new Intl.DateTimeFormat("id-ID", { month: "long", timeZone: tz }).format(now);
  const birthdaysToday = birthdays.filter((b) => b.day === d).map((b) => b.person.id);

  return (
    <div className="mx-auto grid max-w-6xl gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-5">
        {error === "forbidden" && (
          <p className="flex items-center gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-100">
            <IShield className="h-4 w-4 shrink-0" />
            Anda belum punya akses ke halaman itu. Hubungi Managing Director atau kepala departemen jika perlu.
          </p>
        )}
        {error === "leader-only" && (
          <p className="flex items-center gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-100">
            <IShield className="h-4 w-4 shrink-0" />
            Halaman itu khusus Managing Director dan kepala departemen.
          </p>
        )}
        {error === "owner-only" && (
          <p className="flex items-center gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-100">
            <IShield className="h-4 w-4 shrink-0" />
            Halaman itu khusus Managing Director.
          </p>
        )}

        {!tag && <HomeHero birthdaysToday={birthdaysToday} />}

        {!tag && <StoriesBar initialStories={stories ?? []} initialSeen={(views ?? []).map((v) => v.story_id)} />}
        <Feed key={tag ?? "all"} initialPinned={feed.pinned} initialPosts={feed.posts} tag={tag} showTabs />
      </div>

      <aside className="hidden space-y-5 xl:block">
        <div className="sticky top-24 space-y-5">
          <OnlineCard />

          <SideCard title={`Ulang tahun ${monthName}`}>
            {birthdays.length === 0 ? (
              <p className="text-sm text-silver-500">Tidak ada yang berulang tahun bulan ini.</p>
            ) : (
              <ul className="space-y-3">
                {birthdays.map(({ person, day }) => (
                  <li key={person.id} className="flex items-center gap-3">
                    <PersonName person={person} size="sm" subtitle={day === d ? "Hari ini! 🎂" : formatDate(`${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`)} />
                    {day === d && <span className="ml-auto text-xl">🎉</span>}
                  </li>
                ))}
              </ul>
            )}
          </SideCard>

          {trending.length > 0 && (
            <SideCard title="Tagar populer">
              <ul className="flex flex-wrap gap-2">
                {trending.map((t) => (
                  <li key={t.tag}>
                    <Link
                      href={`/admin?tag=${encodeURIComponent(t.tag)}`}
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold transition ${
                        tag === t.tag ? "bg-ink-900 text-white" : "bg-sky-50 text-sky-800 hover:bg-sky-100"
                      }`}
                    >
                      <IHash className="h-3.5 w-3.5" />
                      {t.tag}
                      <span className="text-xs font-normal opacity-70">{t.count}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </SideCard>
          )}

          {newcomers.length > 0 && (
            <SideCard title="Rekan baru">
              <ul className="space-y-3">
                {newcomers.map(({ person, joined }) => (
                  <li key={person.id}>
                    <PersonName person={person} size="sm" subtitle={`Bergabung ${formatDate(joined, {}, tz)}`} />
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
