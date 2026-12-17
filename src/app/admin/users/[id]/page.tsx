import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/portal/avatar";
import { Panel } from "@/components/portal/form-ui";
import { IArrowLeft, ICheck, IChevronRight, IClock, ICrown, ILock } from "@/components/portal/icons";
import { getStaffEmailDomain, requireOwner } from "@/lib/auth";
import { avatarUrl, displayName, formatDate, RANK_LABELS, timeAgo } from "@/lib/portal/shared";
import { createClient } from "@/lib/supabase/server";
import { AccountAvatar, AccountForm, DeleteAccountForm, PasswordPanel, RankForm, StatusForm } from "../forms";
import { getViewerTimeZone } from "@/lib/portal/viewer-time";
import { LiveRefresh } from "@/components/portal/live-refresh";

export const metadata: Metadata = { title: "Kelola akun" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function AccountDetailPage({ params, searchParams }: PageProps<"/admin/users/[id]">) {
  const me = await requireOwner();
  const tz = await getViewerTimeZone();
  const { id } = await params;
  const sp = await searchParams;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const { data: account } = await supabase
    .from("profiles")
    .select("*, position:positions(name)")
    .eq("id", id)
    .maybeSingle();
  if (!account) notFound();

  const [{ data: positions }, { data: roles }, { data: status }, { data: pending }, domain, h] = await Promise.all([
    supabase.from("positions").select("id, name").order("sort_order").order("name"),
    supabase.from("staff_roles").select("id, name, description, permissions").order("sort_order").order("name"),
    supabase.rpc("portal_account_status"),
    supabase.from("profile_change_requests").select("id, created_at").eq("profile_id", id).eq("status", "pending").maybeSingle(),
    getStaffEmailDomain(),
    headers(),
  ]);
  const st = (status ?? []).find((s) => s.id === id);
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const loginUrl = `${h.get("x-forwarded-proto") ?? "https"}://${host}/companyportal`;

  const name = displayName(account);
  const person = { id, name, avatar: avatarUrl(account.avatar_path), lastSeen: account.last_seen_at };
  const isSelf = id === me.id;
  const locked = account.rank === "founder" && !me.isFounder;
  const now = new Date().getTime(); // server component: rendered once per request

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <LiveRefresh tables={["profiles"]} filter={`id=eq.${id}`} />
      <Link href="/admin/users" className="inline-flex items-center gap-1.5 text-sm font-semibold text-silver-600 hover:text-ink-900">
        <IArrowLeft className="h-4 w-4" />
        Akun & akses
      </Link>

      <section className="card-float relative overflow-hidden rounded-[28px]">
        <div className="bg-brand-gradient absolute inset-x-0 top-0 h-24 opacity-90" />
        <div className="dot-grid absolute inset-x-0 top-0 h-24 opacity-40" />
        <div className="relative flex flex-wrap items-end gap-5 px-6 pt-12 pb-6">
          <span className="rounded-full bg-white p-1.5 shadow-lg">
            <Avatar person={person} size="xl" showOnline />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-ink-900">{name}</h1>
              {account.rank !== "staff" && (
                <span className="bg-brand-gradient inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold text-ink-900">
                  <ICrown className="h-3.5 w-3.5" />
                  {RANK_LABELS[account.rank]}
                </span>
              )}
              {!account.is_active && (
                <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">Nonaktif</span>
              )}
            </div>
            <p className="mt-0.5 text-sm text-silver-600">
              {account.position?.name ?? "Jabatan belum ditentukan"}
              {account.employee_code && <span className="font-mono"> · {account.employee_code}</span>}
            </p>
            <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-silver-500">
              <span>Bergabung {formatDate(account.join_date ?? account.created_at.slice(0, 10))}</span>
              <span className="inline-flex items-center gap-1">
                <IClock className="h-3.5 w-3.5" />
                {st?.last_sign_in_at ? `Terakhir masuk ${timeAgo(st.last_sign_in_at, now, tz)}` : "Belum pernah masuk"}
              </span>
            </p>
          </div>
          <Link href={`/admin/people/${id}`} className="btn-secondary">
            Lihat profil
            <IChevronRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {sp.baru === "1" && (
        <div className="flex items-start gap-3 rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900 ring-1 ring-emerald-100">
          <ICheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          <p>
            <strong>Akun dibuat dan langsung bisa dipakai.</strong> Buka password di kartu Login &amp; password, lalu salin info
            login untuk dikirim ke pegawai.
          </p>
        </div>
      )}
      {pending && (
        <Link
          href="/admin/approvals"
          className="flex items-center gap-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-100 transition hover:bg-amber-100/70"
        >
          <IClock className="h-5 w-5 shrink-0 text-amber-600" />
          <span className="flex-1">
            <strong>Ada pengajuan perubahan profil</strong> dari {name} yang menunggu persetujuan.
          </span>
          <IChevronRight className="h-4 w-4" />
        </Link>
      )}

      {locked ? (
        <div className="card-float flex items-start gap-3 rounded-[24px] p-6 text-sm text-silver-600">
          <ILock className="mt-0.5 h-5 w-5 shrink-0 text-silver-500" />
          <p>Akun Founder hanya bisa diubah oleh Founder sendiri. Anda bisa melihat profilnya di daftar Pegawai.</p>
        </div>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <AccountForm
            account={account}
            positions={positions ?? []}
            roles={roles ?? []}
            canPickCofounder={false}
            domain={domain}
          />

          <div className="space-y-6">
            <Panel title="Login & password">
              <PasswordPanel account={account} hasAssigned={Boolean(st?.has_assigned_password)} isSelf={isSelf} loginUrl={loginUrl} />
            </Panel>

            <Panel title="Foto profil">
              <AccountAvatar person={person} />
            </Panel>

            {me.isFounder && !isSelf && account.rank !== "founder" && (
              <Panel title="Pangkat">
                <RankForm id={id} rank={account.rank} />
              </Panel>
            )}

            {!isSelf && account.rank !== "founder" && (
              <>
                <Panel
                  title="Status akun"
                  description={
                    account.is_active
                      ? "Akun aktif. Nonaktifkan jika pegawai cuti panjang atau berhenti; data tetap tersimpan."
                      : "Akun nonaktif: tidak bisa masuk dan tidak tampil di daftar pegawai."
                  }
                >
                  <StatusForm id={id} active={account.is_active} name={name} />
                </Panel>
                <Panel title="Hapus akun" tone="danger">
                  <DeleteAccountForm id={id} name={name} />
                </Panel>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
