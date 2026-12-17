import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminHeading } from "@/components/admin/ui";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { formatAddress, formatPhone } from "@/lib/intl-formats";
import { POINT_KIND_LABELS, TOPUP_STATUS, WALLET_KIND_LABELS, WITHDRAWAL_STATUS } from "@/lib/loyalty-labels";
import { formatIDR, formatNumber } from "@/lib/money";
import { REQUEST_STATUS_LABELS, STATUS_STYLES } from "@/lib/requests";
import { createClient } from "@/lib/supabase/server";
import { AdjustForm } from "../../loyalty/forms";
import { getViewerTimeZone } from "@/lib/portal/viewer-time";

export const metadata: Metadata = { title: "Detail pelanggan" };

const PROVIDERS: Record<string, string> = { google: "Google", facebook: "Facebook", email: "email / nomor HP + password" };
const fmtDate = (d: string, tz: string) =>
  new Date(d).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: /^\d{4}-\d{2}-\d{2}$/.test(d) ? "UTC" : tz });
const fmtTime = (d: string, tz: string) => new Date(d).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: tz });

function Card({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`card-float rounded-[22px] p-5 text-sm ${className}`}>
      <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-silver-500">{title}</p>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-silver-500">{children}</p>;
}

export default async function CustomerDetail({ params }: PageProps<"/admin/customers/[id]">) {
  const profile = await requirePermission("customers.view");
  const tz = await getViewerTimeZone();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const { data: c } = await supabase.from("customers").select("*, customer_phones(*), customer_addresses(*)").eq("id", id).maybeSingle();
  if (!c) notFound();

  const canLoyalty = can(profile, "loyalty");
  const [{ data: loyalty }, { data: orders }, { data: invitedBy }, { data: invited }, { data: wallet }, { data: points }, { data: topups }, { data: withdrawals }] =
    await Promise.all([
      supabase.rpc("customer_loyalty", { p_customer: id }),
      supabase
        .from("shopping_requests")
        .select("code, status, created_at, quoted_total_idr, wallet_used_idr, origin_country, destination_country")
        .eq("user_id", id)
        .order("created_at", { ascending: false })
        .limit(100),
      supabase.from("referrals").select("created_at, referrer:customers!referrals_referrer_id_fkey(id, full_name)").eq("referee_id", id).maybeSingle(),
      supabase
        .from("referrals")
        .select("created_at, purchase_bonus_at, referee:customers!referrals_referee_id_fkey(id, full_name)")
        .eq("referrer_id", id)
        .order("created_at", { ascending: false }),
      supabase.from("wallet_entries").select("*").eq("customer_id", id).order("created_at", { ascending: false }).limit(50),
      supabase.from("point_entries").select("*").eq("customer_id", id).order("created_at", { ascending: false }).limit(50),
      supabase.from("wallet_topups").select("*").eq("customer_id", id).order("created_at", { ascending: false }).limit(20),
      canLoyalty
        ? supabase.from("withdrawal_requests").select("*").eq("customer_id", id).order("created_at", { ascending: false }).limit(20)
        : Promise.resolve({ data: [] }),
    ]);
  const l = loyalty?.[0];
  const phones = [...c.customer_phones].sort((a, b) => Number(b.is_primary) - Number(a.is_primary));

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Link href="/admin/customers" className="text-sm font-semibold text-silver-600 hover:text-ink-900">
        ← Semua pelanggan
      </Link>
      <AdminHeading
        eyebrow="Pelanggan"
        title={c.full_name || "Tanpa nama"}
        description={`Bergabung ${fmtDate(c.created_at, tz)}${c.signup_provider ? ` lewat ${PROVIDERS[c.signup_provider] ?? c.signup_provider}` : ""}`}
        actions={
          c.referral_code ? (
            <span className="rounded-full bg-silver-100 px-3 py-1.5 font-mono text-sm font-semibold text-ink-900">{c.referral_code}</span>
          ) : undefined
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Poin", value: formatNumber(l?.points ?? 0) },
          { label: "Saldo", value: formatIDR(Number(l?.wallet_idr ?? 0)) },
          { label: "Pesanan selesai", value: l?.has_completed_order ? "Pernah" : "Belum", hint: "Menentukan bonus ajak teman untuk pengajaknya" },
        ].map((s) => (
          <div key={s.label} className="card-float rounded-[22px] p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-silver-500">{s.label}</p>
            <p className="mt-2 font-display text-2xl font-bold text-ink-900">{s.value}</p>
            {s.hint && <p className="mt-1 text-xs text-silver-500">{s.hint}</p>}
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Profil">
          <dl className="grid grid-cols-[150px_1fr] gap-x-4 gap-y-2">
            <dt className="text-silver-500">Email</dt>
            <dd className="break-all">
              {c.email ?? "-"}{" "}
              <span className={`text-xs ${c.email_verified_at ? "text-emerald-700" : "text-silver-500"}`}>
                {c.email_verified_at ? "terverifikasi" : "belum verifikasi"}
              </span>
            </dd>
            <dt className="text-silver-500">Cara masuk</dt>
            <dd>{PROVIDERS[c.signup_provider ?? "email"] ?? c.signup_provider}</dd>
            {c.signup_provider !== "email" && (
              <>
                <dt className="text-silver-500">Email akun {PROVIDERS[c.signup_provider ?? ""] ?? "login"}</dt>
                <dd className="break-all">{c.signup_email ?? "-"}</dd>
              </>
            )}
            <dt className="text-silver-500">Jenis kelamin</dt>
            <dd>{c.gender === "male" ? "Laki-laki" : c.gender === "female" ? "Perempuan" : "-"}</dd>
            {(c.birth_place || c.birth_date) && (
              <>
                <dt className="text-silver-500">TTL</dt>
                <dd>
                  {c.birth_place}
                  {c.birth_date ? `, ${fmtDate(c.birth_date, tz)}` : ""}
                </dd>
              </>
            )}
            <dt className="text-silver-500">Profil lengkap</dt>
            <dd>{c.profile_completed_at ? fmtDate(c.profile_completed_at, tz) : "Belum"}</dd>
            {c.bio && (
              <>
                <dt className="text-silver-500">Bio</dt>
                <dd className="whitespace-pre-line">{c.bio}</dd>
              </>
            )}
          </dl>
          <p className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wider text-silver-500">Nomor HP</p>
          {phones.length === 0 ? (
            <Empty>Belum ada.</Empty>
          ) : (
            <ul className="space-y-1">
              {phones.map((p) => (
                <li key={p.id}>
                  <a href={`https://wa.me/${p.phone.replace(/[^0-9]/g, "")}`} target="_blank" rel="noopener noreferrer" className="text-brand-700 underline">
                    {formatPhone(p.phone)}
                  </a>
                  {p.is_primary && <span className="ml-2 text-xs font-semibold text-ink-900">Utama</span>}
                  <span className={`ml-2 text-xs ${p.verified_at ? "text-emerald-700" : "text-silver-500"}`}>
                    {p.verified_at ? "terverifikasi" : "belum verifikasi"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Alamat">
          {c.customer_addresses.length === 0 ? (
            <Empty>Belum ada.</Empty>
          ) : (
            <ul className="space-y-3">
              {c.customer_addresses.map((a) => (
                <li key={a.id}>
                  <span className="font-semibold text-ink-900">{a.label}</span>
                  {a.is_default && <span className="ml-2 text-xs text-silver-500">utama</span>}
                  <br />
                  <span className="text-silver-600">
                    {a.recipient_name}, {formatAddress(a.country_code, a)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title={`Riwayat pesanan (${orders?.length ?? 0})`}>
        {!orders || orders.length === 0 ? (
          <Empty>Belum ada pesanan di akun ini. Pesanan tamu masuk otomatis setelah email / nomor utama terverifikasi.</Empty>
        ) : (
          <div className="-mx-2 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left">
              <thead className="text-xs uppercase tracking-wider text-silver-500">
                <tr>
                  <th className="px-2 py-2 font-semibold">Kode</th>
                  <th className="px-2 py-2 font-semibold">Rute</th>
                  <th className="px-2 py-2 font-semibold">Status</th>
                  <th className="px-2 py-2 text-right font-semibold">Total</th>
                  <th className="px-2 py-2 text-right font-semibold">Tanggal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-silver-100">
                {orders.map((o) => (
                  <tr key={o.code}>
                    <td className="px-2 py-2">
                      <Link href={`/admin/requests/${o.code}`} className="font-mono font-semibold text-ink-900 underline">
                        {o.code}
                      </Link>
                    </td>
                    <td className="px-2 py-2 text-silver-600">
                      {o.origin_country} → {o.destination_country}
                    </td>
                    <td className="px-2 py-2">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLES[o.status]}`}>{REQUEST_STATUS_LABELS[o.status]}</span>
                    </td>
                    <td className="px-2 py-2 text-right">{o.quoted_total_idr !== null ? formatIDR(o.quoted_total_idr) : "-"}</td>
                    <td className="px-2 py-2 text-right text-silver-600">{fmtDate(o.created_at, tz)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Referral">
          <p>
            Diundang oleh:{" "}
            {invitedBy?.referrer ? (
              <Link href={`/admin/customers/${invitedBy.referrer.id}`} className="font-semibold text-ink-900 underline">
                {invitedBy.referrer.full_name}
              </Link>
            ) : (
              <span className="text-silver-500">-</span>
            )}
          </p>
          <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wider text-silver-500">Teman yang diundang ({invited?.length ?? 0})</p>
          {!invited || invited.length === 0 ? (
            <Empty>Belum ada.</Empty>
          ) : (
            <ul className="space-y-1.5">
              {invited.map((r, i) => (
                <li key={i} className="flex flex-wrap items-center gap-2">
                  {r.referee ? (
                    <Link href={`/admin/customers/${r.referee.id}`} className="font-medium text-ink-900 underline">
                      {r.referee.full_name}
                    </Link>
                  ) : (
                    "Akun dihapus"
                  )}
                  <span className="text-xs text-silver-500">{fmtDate(r.created_at, tz)}</span>
                  <span className={`text-xs ${r.purchase_bonus_at ? "text-emerald-700" : "text-silver-500"}`}>
                    {r.purchase_bonus_at ? "sudah belanja, bonus poin ✓" : "belum belanja"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Penyesuaian saldo / poin">
          {canLoyalty ? (
            <AdjustForm customerId={c.id} />
          ) : (
            <Empty>Perlu izin &quot;Loyalty &amp; saldo&quot; untuk menyesuaikan saldo atau poin.</Empty>
          )}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Mutasi saldo">
          {!wallet || wallet.length === 0 ? (
            <Empty>Belum ada.</Empty>
          ) : (
            <ul className="divide-y divide-silver-100">
              {wallet.map((e) => (
                <li key={e.id} className="flex items-start justify-between gap-3 py-2">
                  <span>
                    <span className="block text-ink-900">{WALLET_KIND_LABELS[e.kind] ?? e.kind}</span>
                    {e.note && <span className="block text-xs text-silver-500">{e.note}</span>}
                    <span className="block text-xs text-silver-500">{fmtTime(e.created_at, tz)}</span>
                  </span>
                  <span className={`shrink-0 font-semibold ${e.amount_idr >= 0 ? "text-emerald-700" : "text-ink-900"}`}>
                    {e.amount_idr >= 0 ? "+" : "−"}
                    {formatIDR(Math.abs(e.amount_idr))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Mutasi poin">
          {!points || points.length === 0 ? (
            <Empty>Belum ada.</Empty>
          ) : (
            <ul className="divide-y divide-silver-100">
              {points.map((e) => (
                <li key={e.id} className="flex items-start justify-between gap-3 py-2">
                  <span>
                    <span className="block text-ink-900">{POINT_KIND_LABELS[e.kind] ?? e.kind}</span>
                    {e.note && <span className="block text-xs text-silver-500">{e.note}</span>}
                    <span className="block text-xs text-silver-500">{fmtTime(e.created_at, tz)}</span>
                  </span>
                  <span className={`shrink-0 font-semibold ${e.points >= 0 ? "text-emerald-700" : "text-ink-900"}`}>
                    {e.points >= 0 ? "+" : "−"}
                    {formatNumber(Math.abs(e.points))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {((topups?.length ?? 0) > 0 || (withdrawals?.length ?? 0) > 0) && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Top up saldo">
            {!topups || topups.length === 0 ? (
              <Empty>Belum ada.</Empty>
            ) : (
              <ul className="space-y-2">
                {topups.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-ink-900">{formatIDR(t.confirmed_amount_idr ?? t.amount_idr)}</span>
                    <span className="text-xs text-silver-500">
                      <span className="font-mono">{t.code}</span> · {fmtDate(t.created_at, tz)}
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${TOPUP_STATUS[t.status]?.style ?? ""}`}>
                      {TOPUP_STATUS[t.status]?.label ?? t.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Pencairan saldo">
            {!withdrawals || withdrawals.length === 0 ? (
              <Empty>Belum ada.</Empty>
            ) : (
              <ul className="space-y-2">
                {withdrawals.map((w) => (
                  <li key={w.id} className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-ink-900">{formatIDR(w.amount_idr)}</span>
                    <span className="text-xs text-silver-500">
                      {w.provider} · {fmtDate(w.created_at, tz)}
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${WITHDRAWAL_STATUS[w.status]?.style ?? ""}`}>
                      {WITHDRAWAL_STATUS[w.status]?.label ?? w.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
