import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Eyebrow } from "@/components/site/ui";
import { getCustomerProfile } from "@/lib/customer";
import { getLoyaltySettings, getMyLoyalty } from "@/lib/loyalty";
import { TOPUP_STATUS, WALLET_KIND_LABELS, WITHDRAWAL_METHODS, WITHDRAWAL_STATUS } from "@/lib/loyalty-labels";
import { formatIDR, formatNumber } from "@/lib/money";
import { getSiteSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { AccountNav } from "../account-nav";
import { CancelTopupButton, TopupForm, WithdrawForm } from "../loyalty-forms";

export const metadata: Metadata = { title: "Saldo", robots: { index: false, follow: false } };

const date = (d: string) => new Date(d).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

export default async function WalletPage() {
  const profile = await getCustomerProfile();
  if (!profile) redirect("/masuk?next=/akun/saldo");
  const { customer } = profile;
  if (!customer.profile_completed_at) redirect("/akun/lengkapi?next=/akun/saldo");

  const supabase = await createClient();
  const [loyalty, settings, site, { data: entries }, { data: withdrawals }, { data: topups }] = await Promise.all([
    getMyLoyalty(),
    getLoyaltySettings(),
    getSiteSettings(),
    supabase.from("wallet_entries").select("*").order("created_at", { ascending: false }).limit(40),
    supabase.from("withdrawal_requests").select("*").order("created_at", { ascending: false }).limit(10),
    supabase.from("wallet_topups").select("*").order("created_at", { ascending: false }).limit(10),
  ]);

  const balance = loyalty?.wallet_idr ?? 0;
  const points = loyalty?.points ?? 0;
  const pendingWithdrawal = withdrawals?.find((w) => w.status === "pending");
  const pendingTopups = topups?.filter((t) => t.status === "pending") ?? [];
  const pastTopups = topups?.filter((t) => t.status !== "pending") ?? [];

  return (
    <div className="surface-silver">
      <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
        <div data-reveal>
          <Eyebrow align="left">Akun saya</Eyebrow>
          <h1 className="font-display mt-3 text-3xl font-bold text-ink-900 sm:text-4xl">
            Saldo <span className="text-gradient-brand">Borderlink</span>
          </h1>
          <p className="mt-2 max-w-2xl text-silver-600">Isi lewat transfer, pakai untuk bayar pesanan, atau cairkan kembali ke rekening Anda.</p>
        </div>
        <AccountNav active="/akun/saldo" loyalty={loyalty} pointValue={settings.point_value_idr} />

        <div className="mt-10 grid gap-8 lg:grid-cols-2">
          <section data-reveal className="space-y-8">
            <div className="rounded-[28px] bg-ink-900 p-6 text-white sm:p-8">
              <p className="text-xs font-semibold uppercase tracking-[0.25em] text-white/60">Saldo Borderlink</p>
              <p className="font-display mt-2 text-4xl font-bold">{formatIDR(balance)}</p>
              <p className="mt-2 text-sm text-white/70">
                Pilih “Pakai saldo” saat menyetujui penawaran.
                {points >= settings.min_points_to_convert && (
                  <>
                    {" "}
                    Anda juga punya {formatNumber(points)} poin yang bisa{" "}
                    <Link href="/akun/poin" className="font-semibold text-white underline underline-offset-4">
                      ditukar ke saldo
                    </Link>
                    .
                  </>
                )}
              </p>
            </div>

            {/* Top up */}
            <div className="card-float rounded-[28px] p-6 sm:p-8">
              <h2 className="font-display text-xl font-bold text-ink-900">Top up saldo</h2>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-silver-600">
                <li>Isi jumlah, lalu buat kode top up.</li>
                <li>Transfer sesuai jumlah dan tulis kode di berita transfer.</li>
                <li>Saldo masuk setelah tim kami mengecek transfer (biasanya di hari kerja yang sama).</li>
              </ol>
              {pendingTopups.length > 0 && (
                <ul className="mt-5 space-y-3">
                  {pendingTopups.map((t) => (
                    <li key={t.id} className="rounded-2xl bg-brand-50 p-4 ring-1 ring-brand-200">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-lg font-bold tracking-wider text-ink-900">{t.code}</span>
                        <span className="font-display text-lg font-bold text-ink-900">{formatIDR(t.amount_idr)}</span>
                      </div>
                      <p className="mt-1 text-xs text-silver-600">Menunggu transfer · dibuat {date(t.created_at)}</p>
                      <div className="mt-3 flex items-center justify-between gap-3 border-t border-brand-200 pt-3">
                        <p className="text-xs text-ink-700">
                          Tulis <b>{t.code}</b> di berita transfer.
                        </p>
                        <CancelTopupButton id={t.id} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-5 rounded-2xl bg-silver-50 p-4 text-sm ring-1 ring-silver-200">
                <p className="font-semibold text-ink-900">Rekening tujuan</p>
                <p className="mt-1 whitespace-pre-line text-silver-600">
                  {site.payment_instructions ?? "Detail rekening dikirim tim kami lewat WhatsApp atau email setelah Anda membuat kode top up."}
                </p>
              </div>
              <div className="mt-5">
                {pendingTopups.length >= 3 ? (
                  <p className="text-sm text-silver-600">Selesaikan atau batalkan top up yang menunggu sebelum membuat yang baru.</p>
                ) : (
                  <TopupForm min={settings.topup_min_idr} max={settings.topup_max_idr} />
                )}
              </div>
              {pastTopups.length > 0 && (
                <ul className="mt-6 divide-y divide-silver-200 border-t border-silver-200">
                  {pastTopups.map((t) => (
                    <li key={t.id} className="py-3 text-sm">
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-semibold text-ink-900">
                          {formatIDR(t.confirmed_amount_idr ?? t.amount_idr)}{" "}
                          <span className="font-mono text-xs font-medium text-silver-500">{t.code}</span>
                        </span>
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${TOPUP_STATUS[t.status]?.style}`}>
                          {TOPUP_STATUS[t.status]?.label ?? t.status}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-silver-600">{date(t.created_at)}</p>
                      {t.staff_note && <p className="mt-1 text-xs text-ink-700">Catatan: {t.staff_note}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section data-reveal style={{ "--reveal-delay": "120ms" } as React.CSSProperties} className="space-y-8">
            {/* Withdrawals */}
            <div className="card-float rounded-[28px] p-6 sm:p-8">
              <h2 className="font-display text-xl font-bold text-ink-900">Cairkan saldo</h2>
              <p className="mt-1 text-sm text-silver-600">Ke rekening bank atau e-wallet atas nama Anda. Kami transfer dalam 1–3 hari kerja.</p>
              {pendingWithdrawal ? (
                <p className="mt-4 text-sm text-silver-600">
                  Pencairan {formatIDR(pendingWithdrawal.amount_idr)} ke {pendingWithdrawal.provider} sedang diproses (diajukan{" "}
                  {date(pendingWithdrawal.created_at)}).
                </p>
              ) : balance < settings.min_withdrawal_idr ? (
                <p className="mt-4 text-sm text-silver-600">Minimal pencairan {formatIDR(settings.min_withdrawal_idr)}.</p>
              ) : (
                <div className="mt-5">
                  <WithdrawForm max={balance} min={settings.min_withdrawal_idr} defaultName={customer.full_name ?? ""} />
                </div>
              )}
              {withdrawals && withdrawals.length > 0 && (
                <ul className="mt-6 divide-y divide-silver-200 border-t border-silver-200">
                  {withdrawals.map((w) => (
                    <li key={w.id} className="py-3 text-sm">
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-semibold text-ink-900">{formatIDR(w.amount_idr)}</span>
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${WITHDRAWAL_STATUS[w.status]?.style}`}>
                          {WITHDRAWAL_STATUS[w.status]?.label ?? w.status}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-silver-600">
                        {WITHDRAWAL_METHODS[w.method as keyof typeof WITHDRAWAL_METHODS] ?? w.method} {w.provider} · {w.account_number} ·{" "}
                        {date(w.created_at)}
                      </p>
                      {w.staff_note && <p className="mt-1 text-xs text-ink-700">Catatan: {w.staff_note}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h2 className="font-display text-xl font-bold text-ink-900">Riwayat saldo</h2>
              {entries && entries.length > 0 ? (
                <ul className="mt-4 divide-y divide-silver-200 rounded-[22px] bg-white ring-1 ring-silver-200">
                  {entries.map((e) => (
                    <li key={e.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink-900">{WALLET_KIND_LABELS[e.kind] ?? e.kind}</p>
                        <p className="truncate text-xs text-silver-600">
                          {e.note ? `${e.note} · ` : ""}
                          {date(e.created_at)}
                        </p>
                      </div>
                      <span className={`shrink-0 font-display font-bold ${e.amount_idr > 0 ? "text-emerald-700" : "text-ink-700"}`}>
                        {e.amount_idr > 0 ? "+" : "−"}
                        {formatIDR(Math.abs(e.amount_idr))}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-sm text-silver-600">Belum ada transaksi saldo.</p>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
