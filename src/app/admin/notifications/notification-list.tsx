"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Avatar } from "@/components/portal/avatar";
import { useBadges } from "@/components/portal/badges";
import { IAt, IAward, IBell, IBriefcase, ICalendar, ICheck, ICheckSquare, IChat, IClock, IFlag, IKey, IList, IMegaphone, IPen, IShield, ITag, IUserPlus, IVideo, IX } from "@/components/portal/icons";
import { usePortal } from "@/components/portal/portal-context";
import { NOTIFICATION_PAGE, channelTopic, dayKey } from "@/lib/portal/shared";
import { isKudosBadge, KUDOS_BADGES } from "@/lib/portal/social";
import { LEAVE_KIND, dateRange, type LeaveKind } from "@/lib/portal/work";
import { TimeAgo, useNow, useTimeZone } from "@/components/portal/time";
import type { PortalNotification } from "@/types/database";

type Data = {
  excerpt?: string;
  emoji?: string;
  approved?: boolean;
  note?: string | null;
  badge?: string;
  title?: string;
  name?: string;
  department?: string;
  permissions?: string[] | null;
  kind?: string;
  start?: string;
  end?: string;
  date?: string;
  live?: boolean;
  self?: boolean;
};
type Filter = "all" | "unread" | "mentions";

const MENTION_KINDS = new Set(["post_mention", "post_tag", "comment_mention", "message_mention"]);

function describe(n: PortalNotification): { text: string; icon: ReactNode; tone: string; actorless?: boolean } {
  const d = (n.data ?? {}) as Data;
  const emoji = <span className="text-[13px] leading-none">{d.emoji ?? "👍"}</span>;
  switch (n.kind) {
    case "post_mention":
      return { text: "menyebut Anda dalam postingan", icon: <IAt className="h-3 w-3" />, tone: "bg-sky-500" };
    case "post_tag":
      return { text: "menandai Anda dalam postingan", icon: <ITag className="h-3 w-3" />, tone: "bg-violet-500" };
    case "post_comment":
      return { text: "mengomentari postingan Anda", icon: <IChat className="h-3 w-3" />, tone: "bg-emerald-500" };
    case "comment_reply":
      return { text: "membalas komentar Anda", icon: <IChat className="h-3 w-3" />, tone: "bg-emerald-500" };
    case "comment_mention":
      return { text: "menyebut Anda dalam komentar", icon: <IAt className="h-3 w-3" />, tone: "bg-sky-500" };
    case "post_reaction":
      return { text: "menanggapi postingan Anda", icon: emoji, tone: "bg-white" };
    case "comment_reaction":
      return { text: "menanggapi komentar Anda", icon: emoji, tone: "bg-white" };
    case "story_reaction":
      return { text: "menanggapi story Anda", icon: emoji, tone: "bg-white" };
    case "announcement":
      return { text: "membuat pengumuman", icon: <IMegaphone className="h-3 w-3" />, tone: "bg-brand-600" };
    case "kudos":
      return {
        text: `memberi Anda apresiasi${isKudosBadge(d.badge) ? ` “${KUDOS_BADGES[d.badge].label}” ${KUDOS_BADGES[d.badge].emoji}` : ""}`,
        icon: <IAward className="h-3 w-3" />,
        tone: "bg-fuchsia-500",
      };
    case "message_mention":
      return { text: "menyebut Anda di chat", icon: <IAt className="h-3 w-3" />, tone: "bg-sky-500" };
    case "profile_request":
      return { text: "mengajukan perubahan data profil", icon: <IPen className="h-3 w-3" />, tone: "bg-amber-500" };
    case "profile_reviewed":
      return d.approved
        ? { text: "menyetujui perubahan profil Anda", icon: <ICheck className="h-3 w-3" />, tone: "bg-emerald-500" }
        : { text: "menolak perubahan profil Anda", icon: <IShield className="h-3 w-3" />, tone: "bg-red-500" };
    case "meeting_request":
      return { text: `mengajukan rapat “${d.title ?? "Rapat"}”`, icon: <IVideo className="h-3 w-3" />, tone: "bg-amber-500" };
    case "meeting_reviewed":
      return d.approved
        ? { text: `menyetujui rapat “${d.title ?? "Rapat"}”`, icon: <ICheck className="h-3 w-3" />, tone: "bg-emerald-500" }
        : { text: `menolak pengajuan rapat “${d.title ?? "Rapat"}”`, icon: <IShield className="h-3 w-3" />, tone: "bg-red-500" };
    case "meeting_invite":
      return { text: `mengundang Anda ke rapat “${d.title ?? "Rapat"}”`, icon: <ICalendar className="h-3 w-3" />, tone: "bg-sky-500" };
    case "meeting_updated":
      return { text: `mengubah jadwal rapat “${d.title ?? "Rapat"}”`, icon: <ICalendar className="h-3 w-3" />, tone: "bg-violet-500" };
    case "meeting_started":
      return { text: `memulai rapat “${d.title ?? "Rapat"}”. Gabung sekarang`, icon: <IVideo className="h-3 w-3" />, tone: "bg-red-500" };
    case "meeting_cancelled":
      return { text: `membatalkan rapat “${d.title ?? "Rapat"}”`, icon: <IX className="h-3 w-3" />, tone: "bg-silver-500" };
    case "meeting_guest":
      return {
        text: `Tamu luar ${d.name ?? ""} meminta masuk ke rapat “${d.title ?? "Rapat"}”${d.live ? ". Izinkan dari ruang rapat" : ""}`,
        icon: <IUserPlus className="h-3 w-3" />,
        tone: "bg-sky-500",
        actorless: true,
      };
    case "meeting_action":
      return { text: `memberi Anda tugas dari rapat${d.excerpt ? `: ${d.excerpt}` : ""}`, icon: <IList className="h-3 w-3" />, tone: "bg-brand-600" };
    case "account_request":
      return {
        text: `mengajukan pegawai baru ${d.name ?? ""}${d.department ? ` untuk ${d.department}` : ""}`,
        icon: <IUserPlus className="h-3 w-3" />,
        tone: "bg-amber-500",
      };
    case "account_reviewed":
      return d.approved
        ? { text: `menyetujui pegawai baru ${d.name ?? ""}. Akunnya sudah dibuat`, icon: <ICheck className="h-3 w-3" />, tone: "bg-emerald-500" }
        : { text: `menolak pengajuan pegawai baru ${d.name ?? ""}${d.note ? `: ${d.note}` : ""}`, icon: <IShield className="h-3 w-3" />, tone: "bg-red-500" };
    case "access_changed":
      return {
        text: d.permissions ? "mengatur akses kerja Anda. Lihat di Profil saya" : "mengembalikan akses Anda ke akses tim. Lihat di Profil saya",
        icon: <IKey className="h-3 w-3" />,
        tone: "bg-ink-800",
      };
    case "task_assigned":
      return { text: `memberi Anda tugas “${d.title ?? "Tugas"}”`, icon: <ICheckSquare className="h-3 w-3" />, tone: "bg-brand-600" };
    case "task_comment":
      return { text: `berkomentar di tugas “${d.title ?? "Tugas"}”`, icon: <IChat className="h-3 w-3" />, tone: "bg-emerald-500" };
    case "task_submitted":
      return { text: `mengirim hasil tugas “${d.title ?? "Tugas"}” untuk direview`, icon: <IFlag className="h-3 w-3" />, tone: "bg-violet-500" };
    case "task_reviewed":
      return d.approved
        ? { text: `menerima hasil tugas “${d.title ?? "Tugas"}”. Tugas selesai`, icon: <ICheck className="h-3 w-3" />, tone: "bg-emerald-500" }
        : { text: `meminta revisi tugas “${d.title ?? "Tugas"}”${d.note ? `: ${d.note}` : ""}`, icon: <IPen className="h-3 w-3" />, tone: "bg-orange-500" };
    case "task_due":
      return { text: `Tugas “${d.title ?? "Tugas"}” jatuh tempo dalam 24 jam`, icon: <IClock className="h-3 w-3" />, tone: "bg-red-500", actorless: true };
    case "work_started":
      return { text: "memulai sesi kerja departemen. Masuk dan nyalakan kamera untuk mulai bekerja", icon: <IBriefcase className="h-3 w-3" />, tone: "bg-red-500" };
    case "work_invite":
      return { text: "mengundang Anda ke sesi kerja departemennya", icon: <IVideo className="h-3 w-3" />, tone: "bg-sky-500" };
    case "schedule_updated":
      return { text: d.date ? "mengubah jadwal kerja Anda untuk satu hari" : "mengatur jadwal kerja mingguan Anda", icon: <ICalendar className="h-3 w-3" />, tone: "bg-violet-500" };
    case "leave_request":
      return {
        text: `mengajukan ${LEAVE_KIND[d.kind as LeaveKind]?.toLowerCase() ?? "izin"}${d.start && d.end ? ` ${dateRange(d.start, d.end)}` : ""}`,
        icon: <ICalendar className="h-3 w-3" />,
        tone: "bg-amber-500",
      };
    case "leave_reviewed":
      return d.approved
        ? { text: `menyetujui ${LEAVE_KIND[d.kind as LeaveKind]?.toLowerCase() ?? "izin"} Anda${d.start && d.end ? ` ${dateRange(d.start, d.end)}` : ""}`, icon: <ICheck className="h-3 w-3" />, tone: "bg-emerald-500" }
        : { text: `menolak pengajuan ${LEAVE_KIND[d.kind as LeaveKind]?.toLowerCase() ?? "izin"} Anda${d.note ? `: ${d.note}` : ""}`, icon: <IShield className="h-3 w-3" />, tone: "bg-red-500" };
    case "attendance_missing":
      return d.self
        ? {
            text: `Anda belum masuk kerja (jadwal mulai ${d.start ?? "-"}). ${
              d.live ? "Sesi kerja sudah berjalan: masuk dan nyalakan kamera." : "Sesi kerja departemen belum dimulai."
            }`,
            icon: <IClock className="h-3 w-3" />,
            tone: "bg-red-500",
            actorless: true,
          }
        : {
            text: `belum masuk kerja (jadwal mulai ${d.start ?? "-"})${d.live ? "" : ". Sesi kerja departemen belum dimulai"}`,
            icon: <IClock className="h-3 w-3" />,
            tone: "bg-red-500",
          };
    case "attendance_reviewed":
      return { text: `menolak absensi Anda${d.date ? ` ${dateRange(d.date, d.date)}` : ""}${d.note ? `: ${d.note}` : ""}`, icon: <IClock className="h-3 w-3" />, tone: "bg-red-500" };
    default:
      return { text: "mengirim notifikasi", icon: <IBell className="h-3 w-3" />, tone: "bg-ink-800" };
  }
}

function linkOf(n: PortalNotification): string {
  if (n.post_id) return `/admin/posts/${n.post_id}`;
  if (n.kind === "message_mention" && n.conversation_id) return `/admin/chat/${n.conversation_id}`;
  if (n.kind === "story_reaction") return "/admin";
  if (n.kind === "profile_request" || n.kind === "account_request") return "/admin/approvals";
  if (n.kind === "account_reviewed") return "/admin/departments";
  if (n.kind === "profile_reviewed" || n.kind === "access_changed") return "/admin/profile";
  if (n.meeting_id) {
    const live = n.kind === "meeting_started" || (n.kind === "meeting_guest" && ((n.data ?? {}) as Data).live);
    return live ? `/admin/meet/${n.meeting_id}/room` : `/admin/meet/${n.meeting_id}`;
  }
  if (n.task_id) return `/admin/workspace/task/${n.task_id}`;
  if (n.kind === "leave_request") return "/admin/approvals";
  const dept = n.department_id ? `/admin/workspace/${n.department_id}` : "/admin/workspace";
  if (n.kind === "work_started" || n.kind === "work_invite") return n.department_id ? `${dept}/room` : dept;
  if (n.kind === "schedule_updated" || n.kind === "leave_reviewed") return n.department_id ? `${dept}/schedule` : dept;
  if (n.kind === "attendance_missing") {
    const d = (n.data ?? {}) as Data;
    if (!n.department_id) return dept;
    return d.self ? `${dept}/room` : `${dept}/attendance${d.date ? `?tanggal=${d.date}` : ""}`;
  }
  if (n.kind === "attendance_reviewed") {
    const date = ((n.data ?? {}) as Data).date;
    return n.department_id ? `${dept}/attendance${date ? `?tanggal=${date}` : ""}` : dept;
  }
  return "/admin";
}

function bucket(iso: string, now: number, tz: string) {
  const d = new Date(iso);
  if (dayKey(d, tz) === dayKey(now, tz)) return "Hari ini";
  if (now - d.getTime() < 7 * 24 * 3600 * 1000) return "7 hari terakhir";
  return "Sebelumnya";
}

export function NotificationList({ initial }: { initial: PortalNotification[] }) {
  const { supabase, me, person } = usePortal();
  const { refresh } = useBadges();
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [filter, setFilter] = useState<Filter>("all");
  const [hasMore, setHasMore] = useState(initial.length === NOTIFICATION_PAGE);
  const [loading, setLoading] = useState(false);
  const tz = useTimeZone();
  const now = useNow(60_000);

  useEffect(() => {
    const channel = supabase
      .channel(channelTopic("notifications"))
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "portal_notifications", filter: `user_id=eq.${me.id}` },
        ({ new: row }) => {
          setItems((list) => (list.some((x) => x.id === row.id) ? list : [row as PortalNotification, ...list]));
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, me.id]);

  const markRead = useCallback(
    async (ids: string[] | null) => {
      const stamp = new Date().toISOString();
      setItems((list) => list.map((x) => (!x.read_at && (ids === null || ids.includes(x.id)) ? { ...x, read_at: stamp } : x)));
      await supabase.rpc("portal_read_notifications", { p_ids: ids } as { p_ids: string[] });
      refresh();
    },
    [supabase, refresh],
  );

  const loadMore = async () => {
    const last = items.at(-1);
    if (!last) return;
    setLoading(true);
    const { data } = await supabase
      .from("portal_notifications")
      .select("*")
      .eq("user_id", me.id)
      .lt("created_at", last.created_at)
      .order("created_at", { ascending: false })
      .limit(NOTIFICATION_PAGE);
    setItems((list) => [...list, ...(data ?? [])]);
    setHasMore((data ?? []).length === NOTIFICATION_PAGE);
    setLoading(false);
  };

  const unread = items.filter((x) => !x.read_at).length;
  const shown = items.filter((x) => (filter === "unread" ? !x.read_at : filter === "mentions" ? MENTION_KINDS.has(x.kind) : true));
  const groups: [string, PortalNotification[]][] = [];
  for (const n of shown) {
    const label = bucket(n.created_at, now, tz);
    const g = groups.find(([l]) => l === label);
    if (g) g[1].push(n);
    else groups.push([label, [n]]);
  }

  return (
    <div className="card-float overflow-hidden rounded-[28px]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-silver-100 px-5 pt-5 pb-4 sm:px-6">
        <div>
          <h1 className="text-2xl font-bold text-ink-900">Notifikasi</h1>
          <p className="text-sm text-silver-600">{unread ? `${unread} belum dibaca` : "Semua sudah dibaca"}</p>
        </div>
        <button
          type="button"
          onClick={() => void markRead(null)}
          disabled={!unread}
          className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-brand-700 transition hover:bg-brand-50 disabled:text-silver-400 disabled:hover:bg-transparent"
        >
          <ICheck className="h-4 w-4" />
          Tandai semua dibaca
        </button>
        <div className="flex w-full gap-1.5">
          {(
            [
              ["all", "Semua"],
              ["unread", `Belum dibaca${unread ? ` · ${unread}` : ""}`],
              ["mentions", "Sebutan & tag"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
                filter === key ? "bg-ink-900 text-white" : "bg-silver-100 text-silver-700 hover:bg-silver-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-3xl bg-silver-100 text-silver-500">
            <IBell className="h-7 w-7" />
          </span>
          <p className="mt-4 font-semibold text-ink-900">{filter === "unread" ? "Tidak ada yang belum dibaca" : "Belum ada notifikasi"}</p>
          <p className="mt-1 text-sm text-silver-600">Sebutan, komentar, reaksi dan persetujuan profil akan muncul di sini.</p>
        </div>
      ) : (
        <div className="pb-3">
          {groups.map(([label, list]) => (
            <section key={label}>
              <h2 className="px-6 pt-4 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.25em] text-silver-500">{label}</h2>
              <ul className="px-2 sm:px-3">
                {list.map((n) => {
                  const actor = person(n.actor_id);
                  const d = (n.data ?? {}) as Data;
                  const info = describe(n);
                  return (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => {
                          if (!n.read_at) void markRead([n.id]);
                          router.push(linkOf(n));
                        }}
                        className={`flex w-full items-start gap-3.5 rounded-[20px] px-3 py-3 text-left transition hover:bg-silver-50 ${
                          n.read_at ? "" : "bg-brand-50/50"
                        }`}
                      >
                        <span className="relative shrink-0">
                          <Avatar person={actor} size="lg" />
                          <span
                            className={`absolute -right-1 -bottom-1 flex h-6 w-6 items-center justify-center rounded-full text-white shadow ring-2 ring-white ${info.tone}`}
                          >
                            {info.icon}
                          </span>
                        </span>
                        <span className="min-w-0 flex-1 pt-0.5">
                          <span className="block text-[14px] leading-snug text-ink-800">
                            {info.actorless ? null : <strong className="font-semibold text-ink-900">{actor?.name ?? "Seseorang"} </strong>}
                            {info.text}
                            {d.emoji && (n.kind.endsWith("_reaction") ? <span className="ml-1">{d.emoji}</span> : null)}
                          </span>
                          {d.excerpt && <span className="mt-1 line-clamp-2 block text-[13px] text-silver-600">“{d.excerpt}”</span>}
                          {n.kind === "profile_reviewed" && d.note && (
                            <span className="mt-1 line-clamp-2 block text-[13px] text-silver-600">Catatan: {d.note}</span>
                          )}
                          <span className={`mt-1 block text-xs ${n.read_at ? "text-silver-500" : "font-semibold text-brand-700"}`}>
                            <TimeAgo value={n.created_at} />
                          </span>
                        </span>
                        {!n.read_at && <span className="bg-brand-gradient mt-2 h-2.5 w-2.5 shrink-0 rounded-full" aria-label="Belum dibaca" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {hasMore && filter === "all" && (
            <div className="px-6 pt-2">
              <button type="button" onClick={() => void loadMore()} disabled={loading} className="btn-secondary w-full">
                {loading ? "Memuat…" : "Muat lebih banyak"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
