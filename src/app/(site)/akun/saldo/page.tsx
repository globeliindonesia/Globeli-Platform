import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Eyebrow } from "@/components/site/ui";
import { getCustomerProfile } from "@/lib/customer";
import { getLoyaltySettings, getMyLoyalty, siteBaseUrl } from "@/lib/loyalty";
import { WALLET_KIND_LABELS, WITHDRAWAL_METHODS, WITHDRAWAL_STATUS } from "@/lib/loyalty-labels";
import { formatIDR } from "@/lib/money";
import { SITE } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import { AccountNav } from "../account-nav";
import { ApplyCodeForm, ReferralShare, WithdrawForm } from "../loyalty-forms";

export const metadata: Metadata = { title: "Saldo & referral", robots: { index: false, follow: false } };

const date = (d: string) => new Date(d).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

/** True if the account was created less than `days` days ago (referral codes are for new accounts). */
function joinedWithinDays(createdAt: string, days: number) {
  return Date.now() - new Date(createdAt).getTime() < days * 24 * 3600 * 1000;
}

export default async function WalletPage() {
  const profile = await getCustomerProfile();
  if (!profile) redirect("/masuk?next=/akun/saldo");
  const { customer } = profile;
  if (!customer.profile_completed_at) redirect("/akun/lengkapi?next=/akun/saldo");

  const supabase = await createClient();
  const [loyalty, settings, { data: friends }, { data: myReferral }, { data: entries }, { data: withdrawals }] = await Promise.all([
    getMyLoyalty(),
    getLoyaltySettings(),
    supabase.rpc("my_referrals"),
    supabase.from("referrals").select("code, signup_bonus_at, purchase_bonus_at").eq("referee_id", customer.id).maybeSingle(),
    supabase.from("wallet_entries").select("*").order("created_at", { ascending: false }).limit(40),
    supabase.from("withdrawal_requests").select("*").order("created_at", { ascending: false }).limit(10),
  ]);

  const balance = loyalty?.wallet_idr ?? 0;
  const hasOrder = loyalty?.has_completed_order ?? false;
  const code = loyalty?.referral_code ?? customer.referral_code ?? "";
  const link = `${siteBaseUrl()}/undang/${code}`;
  const signup = formatIDR(settings.referral_signup_bonus_idr);
  const purchase = formatIDR(settings.referral_purchase_bonus_idr);
  const isNew = joinedWithinDays(customer.created_at, 30);
  const canApply = settings.referral_enabled && !myReferral && isNew && !hasOrder;
  const pending = withdrawals?.find((w) => w.status === "pending");

  return (
    <div className="surface-silver">
      <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
        <div data-reveal>
          <Eyebrow align="left">Akun saya</Eyebrow>
          <h1 className="font-display mt-3 text-3xl font-bold text-ink-900 sm:text-4xl">
            Saldo & <span className="text-gradient-brand">referral</span>
          </h1>
        </div>
        <AccountNav active="/akun/saldo" loyalty={loyalty} />

        <div className="mt-10 grid gap-8 lg:grid-cols-2">
          {/* Referral */}
          <section data-reveal className="card-float rounded-[28px] p-6 sm:p-8">
            <h2 className="font-display text-2xl font-bold text-ink-900">Ajak teman, sama-sama untung</h2>
            {settings.referral_enabled ? (
              <>
                <ol className="mt-5 space-y-3 text-sm text-ink-700">
                  <li className="flex gap-3">
                    <Step n={1} />
                    <span>
                      Teman daftar lewat link atau kode Anda, melengkapi profil, dan memverifikasi nomor HP:{" "}
                      <b className="text-ink-900">Anda dan teman masing-masing dapat {signup}.</b>
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <Step n={2} />
                    <span>
                      Saat pesanan pertama teman selesai: <b className="text-ink-900">masing-masing dapat {purchase} lagi.</b>
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <Step n={3} />
                    <span>Saldo bisa memotong harga pesanan, dan bisa dicairkan setelah Anda sendiri menyelesaikan pembelian pertama.</span>
                  </li>
                </ol>
                <div className="mt-6">
                  <ReferralShare
                    code={code}
                    link={link}
                    message={`Belanja dari luar negeri lewat ${SITE.brand}, pakai kode ${code} biar kita sama-sama dapat saldo:`}
                  />
                </div>

                <h3 className="mt-8 text-sm font-semibold uppercase tracking-[0.2em] text-silver-500">
                  Teman yang Anda ajak ({friends?.length ?? 0})
                </h3>
                {friends && friends.length > 0 ? (
                  <ul className="mt-3 divide-y divide-silver-200 rounded-2xl bg-silver-50 ring-1 ring-silver-200">
                    {friends.map((f, i) => (
                      <li key={i} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                        <span>
                          <span className="font-semibold text-ink-900">{f.friend.trim()}</span>
                          <span className="block text-xs text-silver-500">Bergabung {date(f.joined_at)}</span>
                        </span>
                        <span className="flex flex-wrap justify-end gap-1.5 text-xs font-semibold">
                          <Badge done={f.signup_bonus} label={`Daftar ${signup}`} />
                          <Badge done={f.purchase_bonus} label={`Belanja ${purchase}`} />
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-silver-600">Belum ada. Bagikan link Anda ke teman atau keluarga.</p>
                )}

                {canApply && (
                  <div className="mt-8 rounded-2xl border border-dashed border-silver-300 p-5">
                    <p className="font-semibold text-ink-900">Punya kode dari teman?</p>
                    <p className="mb-3 mt-1 text-sm text-silver-600">Bisa dipakai sekali, maksimal 30 hari setelah daftar.</p>
                    <ApplyCodeForm />
                  </div>
                )}
                {myReferral && (
                  <p className="mt-8 rounded-2xl bg-silver-50 px-4 py-3 text-sm text-silver-600 ring-1 ring-silver-200">
                    Anda bergabung dengan kode <span className="font-mono font-semibold text-ink-900">{myReferral.code}</span>.{" "}
                    {myReferral.signup_bonus_at ? "Bonus daftar sudah masuk." : "Bonus daftar masuk setelah profil lengkap dan nomor HP utama terverifikasi."}
                  </p>
                )}
              </>
            ) : (
              <p className="mt-3 text-silver-600">Program referral sedang dijeda.</p>
            )}
          </section>

          {/* Wallet */}
          <section data-reveal style={{ "--reveal-delay": "120ms" } as React.CSSProperties} className="space-y-8">
            <div className="rounded-[28px] bg-ink-900 p-6 text-white sm:p-8">
              <p className="text-xs font-semibold uppercase tracking-[0.25em] text-white/60">Saldo Borderlink</p>
              <p className="font-display mt-2 text-4xl font-bold">{formatIDR(balance)}</p>
              <p className="mt-2 text-sm text-white/70">
                {hasOrder
                  ? `${formatIDR(loyalty?.cashable_idr ?? 0)} bisa dicairkan ke rekening atau e-wallet.`
                  : "Pakai untuk memotong harga saat menyetujui penawaran. Bisa dicairkan setelah pembelian pertama Anda selesai."}
              </p>
            </div>

            <div className="card-float rounded-[28px] p-6 sm:p-8">
              <h2 className="font-display text-xl font-bold text-ink-900">Cairkan saldo</h2>
              {pending ? (
                <p className="mt-3 text-sm text-silver-600">
                  Pencairan {formatIDR(pending.amount_idr)} ke {pending.provider} sedang diproses (diajukan {date(pending.created_at)}).
                </p>
              ) : !hasOrder ? (
                <p className="mt-3 text-sm text-silver-600">Tersedia setelah pesanan pertama Anda selesai.</p>
              ) : balance < settings.min_withdrawal_idr ? (
                <p className="mt-3 text-sm text-silver-600">Minimal pencairan {formatIDR(settings.min_withdrawal_idr)}.</p>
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
                        {WITHDRAWAL_METHODS[w.method as keyof typeof WITHDRAWAL_METHODS] ?? w.method} {w.provider} · {w.account_number} · {date(w.created_at)}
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

function Step({ n }: { n: number }) {
  return (
    <span className="bg-brand-gradient flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white">{n}</span>
  );
}

function Badge({ done, label }: { done: boolean; label: string }) {
  return (
    <span className={`rounded-full px-2 py-0.5 ${done ? "bg-emerald-100 text-emerald-800" : "bg-silver-200 text-silver-600"}`}>
      {done ? "✓ " : ""}
      {label}
    </span>
  );
}
