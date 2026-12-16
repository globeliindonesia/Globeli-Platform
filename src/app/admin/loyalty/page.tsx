import type { Metadata } from "next";
import { AdminHeading } from "@/components/admin/ui";
import { requirePermission } from "@/lib/auth";
import { getLoyaltySettings } from "@/lib/loyalty";
import { formatIDR, formatNumber } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { SettingsForm } from "./forms";
import { LoyaltyTabs, pendingCounts } from "./tabs";

export const metadata: Metadata = { title: "Loyalty" };

export default async function LoyaltyPage() {
  await requirePermission("loyalty");
  const supabase = await createClient();
  const [settings, counts, { data: overview }] = await Promise.all([
    getLoyaltySettings(),
    pendingCounts(supabase),
    supabase.rpc("loyalty_overview"),
  ]);
  const o = overview?.[0];
  const walletOutstanding = Number(o?.wallet_outstanding_idr ?? 0);
  const pointsOutstanding = Number(o?.points_outstanding ?? 0);
  const referrals = Number(o?.referral_count ?? 0);

  const stats = [
    { label: "Saldo pelanggan beredar", value: formatIDR(walletOutstanding), hint: "Total saldo yang belum dipakai / dicairkan" },
    {
      label: "Poin beredar",
      value: formatNumber(pointsOutstanding),
      hint: `Senilai ${formatIDR(pointsOutstanding * settings.point_value_idr)} bila dipakai semua`,
    },
    { label: "Teman diajak", value: formatNumber(referrals), hint: "Akun yang mendaftar dengan kode referral" },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <AdminHeading
        eyebrow="Loyalty"
        title="Poin, saldo & referral"
        description="Atur nilai poin, bonus daftar dan ajak teman, batas top up dan pencairan. Perubahan berlaku untuk transaksi berikutnya."
      />
      <LoyaltyTabs active="/admin/loyalty" counts={counts} />

      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map((s) => (
          <div key={s.label} className="card-float rounded-[22px] p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-silver-500">{s.label}</p>
            <p className="mt-2 font-display text-2xl font-bold text-ink-900">{s.value}</p>
            <p className="mt-1 text-xs text-silver-500">{s.hint}</p>
          </div>
        ))}
      </div>

      <section className="card-float rounded-[24px] p-6">
        <SettingsForm settings={settings} />
      </section>

      <section className="rounded-[24px] border border-silver-200 bg-silver-50 p-6 text-sm leading-relaxed text-silver-700">
        <p className="mb-2 font-semibold text-ink-900">Cara kerja</p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <b>Bonus daftar</b>: {formatNumber(settings.signup_bonus_points)} poin, sekali per akun, saat pelanggan selesai mengisi data diri.
          </li>
          <li>
            <b>Ajak teman</b>: teman memasukkan kode referral saat daftar (atau lewat link undangan). Pengajak tidak dapat apa-apa saat teman
            daftar; pengajak dapat {formatNumber(settings.referral_purchase_bonus_points)} poin saat pesanan pertama teman berstatus
            &quot;Selesai&quot;, tanpa minimum belanja. Teman tetap dapat bonus daftar biasa.
          </li>
          <li>
            <b>Belanja</b>: 1 poin setiap kelipatan {formatIDR(settings.idr_per_point)} dari total penawaran dikurangi potongan poin, saat status
            menjadi &quot;Selesai&quot;.
          </li>
          <li>
            <b>Pakai poin</b>: 1 poin = {formatIDR(settings.point_value_idr)}. Bisa memotong harga tanpa batas saat pelanggan menyetujui penawaran,
            atau ditukar ke saldo mulai {formatNumber(settings.min_points_to_convert)} poin.
          </li>
          <li>
            <b>Saldo</b>: diisi lewat top up (transfer manual, dikonfirmasi di tab Top up saldo) atau tukar poin; dipakai bayar pesanan; bisa
            dicairkan ke rekening atau e-wallet.
          </li>
          <li>Penawaran yang lunas penuh dengan poin dan saldo langsung berstatus &quot;Lunas&quot;.</li>
          <li>Pesanan yang dibatalkan / ditolak otomatis mengembalikan poin dan saldo yang dipakai.</li>
        </ul>
      </section>
    </div>
  );
}
