import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Eyebrow } from "@/components/site/ui";
import { getCustomerProfile } from "@/lib/customer";
import { getLoyaltySettings, getMyLoyalty, siteBaseUrl } from "@/lib/loyalty";
import { POINT_KIND_LABELS } from "@/lib/loyalty-labels";
import { formatIDR, formatNumber } from "@/lib/money";
import { SITE } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import { AccountNav } from "../account-nav";
import { ApplyCodeForm, ConvertForm, ReferralShare } from "../loyalty-forms";

export const metadata: Metadata = { title: "Poin & referral", robots: { index: false, follow: false } };

const date = (d: string) => new Date(d).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

/** True if the account was created less than `days` days ago (referral codes are for new accounts). */
function joinedWithinDays(createdAt: string, days: number) {
  return Date.now() - new Date(createdAt).getTime() < days * 24 * 3600 * 1000;
}

export default async function PointsPage() {
  const profile = await getCustomerProfile();
  if (!profile) redirect("/masuk?next=/akun/poin");
  const { customer } = profile;
  if (!customer.profile_completed_at) redirect("/akun/lengkapi?next=/akun/poin");

  const supabase = await createClient();
  const [loyalty, settings, { data: friends }, { data: myReferral }, { data: entries }] = await Promise.all([
    getMyLoyalty(),
    getLoyaltySettings(),
    supabase.rpc("my_referrals"),
    supabase.from("referrals").select("code").eq("referee_id", customer.id).maybeSingle(),
    supabase.from("point_entries").select("*").order("created_at", { ascending: false }).limit(40),
  ]);
  const points = loyalty?.points ?? 0;
  const value = settings.point_value_idr;
  const min = settings.min_points_to_convert;
  const code = loyalty?.referral_code ?? customer.referral_code ?? "";
  const link = `${siteBaseUrl()}/undang/${code}`;
  const bonus = settings.referral_purchase_bonus_points;
  const canApply = settings.referral_enabled && !myReferral && joinedWithinDays(customer.created_at, 30) && !loyalty?.has_completed_order;

  const ways = [
    { points: `+${formatNumber(settings.signup_bonus_points)}`, title: "Daftar akun", text: "Sekali, saat profil Anda lengkap." },
    {
      points: `+${formatNumber(bonus)}`,
      title: "Ajak teman",
      text: "Untuk setiap teman yang daftar dengan kode Anda, saat pesanan pertamanya selesai.",
    },
    { points: "+1", title: "Belanja", text: `Setiap kelipatan ${formatIDR(settings.idr_per_point)}, saat pesanan selesai.` },
  ];

  return (
    <div className="surface-silver">
      <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
        <div data-reveal>
          <Eyebrow align="left">Akun saya</Eyebrow>
          <h1 className="font-display mt-3 text-3xl font-bold text-ink-900 sm:text-4xl">
            Poin & <span className="text-gradient-brand">referral</span>
          </h1>
          <p className="mt-2 max-w-2xl text-silver-600">
            1 poin = {formatIDR(value)}. Pakai sebagai potongan harga kapan saja, atau tukar ke Saldo Borderlink mulai {formatNumber(min)} poin.
          </p>
        </div>
        <AccountNav active="/akun/poin" loyalty={loyalty} pointValue={value} />

        <div className="mt-10 grid gap-8 lg:grid-cols-2">
          {/* Balance + convert */}
          <section data-reveal className="space-y-8">
            <div className="rounded-[28px] bg-ink-900 p-6 text-white sm:p-8">
              <p className="text-xs font-semibold uppercase tracking-[0.25em] text-white/60">Poin Anda</p>
              <p className="font-display mt-2 text-4xl font-bold">
                {formatNumber(points)} <span className="text-lg font-semibold text-white/60">poin</span>
              </p>
              <p className="mt-2 text-sm text-white/70">
                Senilai {formatIDR(Math.max(points, 0) * value)}. Pilih “Pakai poin” saat menyetujui penawaran untuk memotong harga.
              </p>
            </div>

            <div className="card-float rounded-[28px] p-6 sm:p-8">
              <h2 className="font-display text-xl font-bold text-ink-900">Tukar ke saldo</h2>
              <p className="mt-1 text-sm text-silver-600">
                Minimal {formatNumber(min)} poin. Saldo bisa dipakai bayar pesanan atau dicairkan ke rekening.
              </p>
              <div className="mt-5">
                {points >= min ? (
                  <ConvertForm points={points} min={min} value={value} />
                ) : (
                  <div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-silver-200">
                      <div className="bg-brand-gradient h-full rounded-full" style={{ width: `${Math.min(100, (Math.max(points, 0) / min) * 100)}%` }} />
                    </div>
                    <p className="mt-2 text-sm text-silver-600">
                      Kurang <b className="text-ink-900">{formatNumber(min - Math.max(points, 0))} poin</b> lagi untuk bisa ditukar.
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div>
              <h2 className="font-display text-xl font-bold text-ink-900">Cara dapat poin</h2>
              <ul className="mt-4 grid gap-3 sm:grid-cols-3">
                {ways.map((w) => (
                  <li key={w.title} className="rounded-[22px] bg-white p-5 ring-1 ring-silver-200">
                    <p className="font-display text-2xl font-bold text-brand-600">{w.points}</p>
                    <p className="mt-1 font-semibold text-ink-900">{w.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-silver-600">{w.text}</p>
                  </li>
                ))}
              </ul>
              {!settings.points_enabled && (
                <p className="mt-3 text-sm text-silver-600">Poin belanja dan bonus daftar sedang dijeda. Poin yang sudah Anda miliki tetap aman.</p>
              )}
            </div>
          </section>

          {/* Referral */}
          <section data-reveal style={{ "--reveal-delay": "120ms" } as React.CSSProperties} className="card-float rounded-[28px] p-6 sm:p-8">
            <h2 className="font-display text-2xl font-bold text-ink-900">Ajak teman belanja</h2>
            {settings.referral_enabled ? (
              <>
                <ol className="mt-5 space-y-3 text-sm text-ink-700">
                  <li className="flex gap-3">
                    <Step n={1} />
                    <span>Bagikan kode atau link Anda. Teman memasukkan kode saat mengisi data diri pertama kali.</span>
                  </li>
                  <li className="flex gap-3">
                    <Step n={2} />
                    <span>Teman dapat bonus daftar {formatNumber(settings.signup_bonus_points)} poin seperti biasa.</span>
                  </li>
                  <li className="flex gap-3">
                    <Step n={3} />
                    <span>
                      Saat pesanan pertama teman selesai: <b className="text-ink-900">Anda dapat {formatNumber(bonus)} poin</b> (senilai{" "}
                      {formatIDR(bonus * value)}).
                    </span>
                  </li>
                </ol>
                <div className="mt-6">
                  <ReferralShare
                    code={code}
                    link={link}
                    message={`Belanja dari luar negeri lewat ${SITE.brand}. Daftar pakai kode ${code} ya:`}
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
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                            f.purchased ? "bg-emerald-100 text-emerald-800" : "bg-silver-200 text-silver-600"
                          }`}
                        >
                          {f.purchased ? `✓ +${formatNumber(bonus)} poin` : "Belum belanja"}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-silver-600">Belum ada. Bagikan link Anda ke teman atau keluarga.</p>
                )}

                {canApply && (
                  <div className="mt-8 rounded-2xl border border-dashed border-silver-300 p-5">
                    <p className="font-semibold text-ink-900">Diajak teman tapi lupa memasukkan kodenya?</p>
                    <p className="mb-3 mt-1 text-sm text-silver-600">Masih bisa dipakai sekali, maksimal 30 hari setelah daftar dan sebelum pesanan pertama selesai.</p>
                    <ApplyCodeForm />
                  </div>
                )}
                {myReferral && (
                  <p className="mt-8 rounded-2xl bg-silver-50 px-4 py-3 text-sm text-silver-600 ring-1 ring-silver-200">
                    Anda bergabung dengan kode <span className="font-mono font-semibold text-ink-900">{myReferral.code}</span>.
                  </p>
                )}
              </>
            ) : (
              <p className="mt-3 text-silver-600">Program referral sedang dijeda.</p>
            )}
          </section>
        </div>

        <section data-reveal className="mt-14">
          <h2 className="font-display text-xl font-bold text-ink-900">Riwayat poin</h2>
          {entries && entries.length > 0 ? (
            <ul className="mt-4 divide-y divide-silver-200 rounded-[22px] bg-white ring-1 ring-silver-200">
              {entries.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink-900">{POINT_KIND_LABELS[e.kind] ?? e.kind}</p>
                    <p className="truncate text-xs text-silver-600">
                      {e.note ? `${e.note} · ` : ""}
                      {date(e.created_at)}
                    </p>
                  </div>
                  <span className={`shrink-0 font-display font-bold ${e.points > 0 ? "text-emerald-700" : "text-ink-700"}`}>
                    {e.points > 0 ? "+" : ""}
                    {formatNumber(e.points)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-silver-600">Belum ada poin.</p>
          )}
        </section>
      </div>
    </div>
  );
}

function Step({ n }: { n: number }) {
  return (
    <span className="bg-brand-gradient flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white">{n}</span>
  );
}
