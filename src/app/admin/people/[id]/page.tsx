import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Avatar } from "@/components/portal/avatar";
import {
  IArrowLeft,
  IBriefcase,
  IClock,
  ICake,
  ICalendar,
  ICrown,
  IUsers,
  IGear,
  IId,
  IMail,
  IPen,
  IPhone,
  IUser,
} from "@/components/portal/icons";
import { MessageButton } from "@/components/portal/message-button";
import { LastActive } from "@/components/portal/presence";
import { ColleagueTime } from "@/components/portal/time";
import { requireStaff } from "@/lib/auth";
import {
  avatarUrl,
  displayName,
  formatDate,
  formatPhone,
  GENDER_LABELS,
  RANK_LABELS,
  yearsSince,
} from "@/lib/portal/shared";
import { createClient } from "@/lib/supabase/server";
import { ProfilePosts } from "./profile-posts";
import { LiveRefresh } from "@/components/portal/live-refresh";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: PageProps<"/admin/people/[id]">): Promise<Metadata> {
  const { id } = await params;
  if (!UUID.test(id)) return { title: "Profil" };
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("full_name, email").eq("id", id).maybeSingle();
  return { title: data ? displayName(data) : "Profil" };
}

function Detail({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-silver-100 text-ink-800">{icon}</span>
      <div className="min-w-0">
        <dt className="text-[11px] font-semibold uppercase tracking-[0.18em] text-silver-500">{label}</dt>
        <dd className="mt-0.5 text-sm font-medium break-words text-ink-900">{children}</dd>
      </div>
    </div>
  );
}

export default async function PersonPage({ params }: PageProps<"/admin/people/[id]">) {
  const me = await requireStaff();
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const { data: p } = await supabase
    .from("profiles")
    .select(
      "id, full_name, email, employee_code, avatar_path, rank, gender, timezone, bio, birth_place, birth_date, join_date, phone, is_active, last_seen_at, created_at, position:positions(name), department:portal_departments!profiles_department_id_fkey(name, head_id), function:portal_department_functions!profiles_function_id_fkey(name, manager_id)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!p || (!p.is_active && !me.isOwner)) notFound();
  const { count: postCount } = await supabase.from("portal_posts").select("id", { count: "exact", head: true }).eq("author_id", id);

  const name = displayName(p);
  const person = { id: p.id, name, avatar: avatarUrl(p.avatar_path), lastSeen: p.last_seen_at };
  const isSelf = p.id === me.id;
  const canManage = me.isOwner;
  const department = p.department
    ? [
        `${p.department.name}${p.department.head_id === p.id ? " (kepala)" : ""}`,
        p.function ? `${p.function.name}${p.function.manager_id === p.id ? " (manager)" : ""}` : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : null;
  const tenure = yearsSince(p.join_date);
  const age = yearsSince(p.birth_date);
  const ttl = [p.birth_place, p.birth_date ? formatDate(p.birth_date) : null].filter(Boolean).join(", ");
  const waNumber = p.phone?.replace(/^\+/, "");

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <LiveRefresh tables={["profiles"]} filter={`id=eq.${p.id}`} />
      <Link href="/admin/people" className="inline-flex items-center gap-1.5 text-sm font-semibold text-silver-600 hover:text-ink-900">
        <IArrowLeft className="h-4 w-4" />
        Daftar pegawai
      </Link>

      <section className="card-float relative overflow-hidden rounded-[28px]">
        <div className="relative h-36 overflow-hidden sm:h-44">
          <div className="absolute inset-0 bg-gradient-to-br from-ink-900 via-ink-800 to-ink-700" />
          <div className="dot-grid absolute inset-0 opacity-30 invert" />
          <div className="bg-brand-gradient absolute -right-20 -bottom-24 h-64 w-64 rounded-full opacity-80 blur-[2px]" />
          <div className="absolute -right-6 -bottom-10 h-40 w-40 rounded-full border border-white/20" />
          <p className="absolute top-5 left-6 text-[10px] font-semibold uppercase tracking-[0.4em] text-white/60">
            b&apos;OrderLink · Company Portal
          </p>
        </div>
        <div className="relative px-6 pb-6">
          <div className="-mt-14 flex flex-wrap items-end gap-5 sm:-mt-16">
            <span className="rounded-full bg-white p-1.5 shadow-xl">
              <Avatar person={person} size="2xl" showOnline />
            </span>
            <div className="flex flex-1 flex-wrap justify-end gap-2 pb-2">
              {isSelf ? (
                <Link href="/admin/profile" className="btn-secondary">
                  <IPen className="h-4 w-4" />
                  Edit profil
                </Link>
              ) : (
                p.is_active && <MessageButton userId={p.id} />
              )}
              {canManage && (
                <Link href={`/admin/users/${p.id}`} className="btn-secondary">
                  <IGear className="h-4 w-4" />
                  Kelola akun
                </Link>
              )}
            </div>
          </div>
          <div className="mt-4">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-3xl font-bold tracking-tight text-ink-900">{name}</h1>
              {p.rank !== "staff" && (
                <span className="bg-brand-gradient inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold text-ink-900">
                  <ICrown className="h-3.5 w-3.5" />
                  {RANK_LABELS[p.rank]}
                </span>
              )}
              {!p.is_active && (
                <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">Akun nonaktif</span>
              )}
            </div>
            <p className="mt-1 text-lg text-silver-600">
              {p.position?.name ?? (p.rank === "founder" ? RANK_LABELS.founder : "Jabatan belum ditentukan")}
              {department && <span className="text-silver-500"> · {department}</span>}
            </p>
            <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-silver-600">
              <LastActive id={p.id} lastSeen={p.last_seen_at} />
              {p.timezone && !isSelf && (
                <span className="inline-flex items-center gap-1.5">
                  <IClock className="h-4 w-4 text-silver-500" />
                  <ColleagueTime tz={p.timezone} compact />
                </span>
              )}
              {p.employee_code && <span className="font-mono">{p.employee_code}</span>}
              <span>{postCount ?? 0} postingan</span>
            </p>
            {p.bio && <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-ink-800">{p.bio}</p>}
          </div>
        </div>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
        <section className="card-float rounded-[24px] p-5 lg:sticky lg:top-24">
          <h2 className="mb-1 text-xs font-semibold uppercase tracking-[0.2em] text-silver-500">Informasi pegawai</h2>
          <dl className="divide-y divide-silver-100">
            <Detail icon={<IUser className="h-4 w-4" />} label="Nama lengkap">
              {name}
            </Detail>
            <Detail icon={<IBriefcase className="h-4 w-4" />} label="Jabatan">
              {p.position?.name ?? "-"}
            </Detail>
            <Detail icon={<IUsers className="h-4 w-4" />} label="Departemen">
              {department ?? "-"}
            </Detail>
            <Detail icon={<IId className="h-4 w-4" />} label="ID pegawai">
              <span className="font-mono">{p.employee_code ?? "-"}</span>
            </Detail>
            <Detail icon={<IUser className="h-4 w-4" />} label="Jenis kelamin">
              {p.gender ? GENDER_LABELS[p.gender] : "-"}
            </Detail>
            <Detail icon={<ICake className="h-4 w-4" />} label="Tempat, tanggal lahir">
              {ttl || "-"}
              {age !== null && <span className="ml-1 text-silver-500">({age} tahun)</span>}
            </Detail>
            <Detail icon={<ICalendar className="h-4 w-4" />} label="Tanggal masuk">
              {p.join_date ? formatDate(p.join_date) : "-"}
              {tenure !== null && (
                <span className="ml-1 text-silver-500">({tenure < 1 ? "kurang dari 1 tahun" : `${tenure} tahun`})</span>
              )}
            </Detail>
            {p.timezone && (
              <Detail icon={<IClock className="h-4 w-4" />} label="Waktu setempat">
                <ColleagueTime tz={p.timezone} />
              </Detail>
            )}
            <Detail icon={<IMail className="h-4 w-4" />} label="Email perusahaan">
              {p.email ? (
                <a href={`mailto:${p.email}`} className="hover:text-brand-700 hover:underline">
                  {p.email}
                </a>
              ) : (
                "-"
              )}
            </Detail>
            <Detail icon={<IPhone className="h-4 w-4" />} label="No. HP">
              {p.phone ? (
                <span className="flex flex-wrap items-center gap-2">
                  <a href={`tel:${p.phone}`} className="hover:text-brand-700 hover:underline">
                    {formatPhone(p.phone)}
                  </a>
                  <a
                    href={`https://wa.me/${waNumber}`}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                  >
                    WhatsApp
                  </a>
                </span>
              ) : (
                "-"
              )}
            </Detail>
          </dl>
        </section>

        <ProfilePosts authorId={p.id} name={name} isSelf={isSelf} />
      </div>
    </div>
  );
}
