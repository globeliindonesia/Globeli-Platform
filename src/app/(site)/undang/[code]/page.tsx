import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { IconArrowRight, IconCheck } from "@/components/site/icons";
import { Eyebrow } from "@/components/site/ui";
import { getLoyaltySettings } from "@/lib/loyalty";
import { REFERRAL_CODE_PATTERN } from "@/lib/loyalty-labels";
import { formatIDR } from "@/lib/money";
import { SITE, formatList } from "@/lib/site";

export const metadata: Metadata = {
  title: "Undangan dari teman",
  description: `Daftar ${SITE.brand} dengan kode teman Anda dan dapatkan saldo belanja.`,
  robots: { index: false, follow: false },
};

/** Landing page of a referral link: explains the bonus, then sign-up keeps the code (see /masuk ?ref=). */
export default async function InvitePage({ params }: PageProps<"/undang/[code]">) {
  const code = (await params).code.toUpperCase();
  if (!REFERRAL_CODE_PATTERN.test(code)) notFound();
  const s = await getLoyaltySettings();
  const signup = formatIDR(s.referral_signup_bonus_idr);
  const purchase = formatIDR(s.referral_purchase_bonus_idr);

  return (
    <div className="surface-silver relative overflow-hidden">
      <div aria-hidden className="dot-grid absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
      <div className="relative mx-auto max-w-3xl px-5 py-16 text-center sm:px-8 sm:py-24">
        <div data-reveal>
          <Eyebrow>Undangan</Eyebrow>
        </div>
        <h1 data-reveal className="mt-6 text-4xl font-bold leading-tight tracking-tight text-ink-900 sm:text-5xl">
          Teman Anda mengajak belanja <span className="text-gradient-brand">lintas negara.</span>
        </h1>
        <p data-reveal className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-silver-600">
          {SITE.brand} membelikan barang dari {formatList(SITE.routes)} dan mengirimnya ke rumah Anda, atau mengirim produk
          Indonesia untuk Anda di luar negeri.
        </p>

        {s.referral_enabled ? (
          <div data-reveal className="card-float mx-auto mt-10 max-w-xl rounded-[28px] p-7 text-left sm:p-9">
            <p className="text-sm font-semibold text-silver-500">
              Kode undangan <span className="font-mono text-base font-bold text-ink-900">{code}</span>
            </p>
            <ul className="mt-5 space-y-4">
              {[
                [`${signup} saldo untuk Anda`, "Setelah daftar, lengkapi profil, dan verifikasi nomor HP."],
                [`${purchase} lagi setelah belanja pertama`, "Saat pesanan pertama Anda selesai. Teman Anda juga dapat bonus yang sama."],
                ["Saldo bisa dicairkan", "Setelah Anda menyelesaikan pembelian pertama. Sebelumnya bisa dipakai memotong harga pesanan."],
              ].map(([title, text]) => (
                <li key={title} className="flex gap-3">
                  <span className="bg-brand-gradient mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white">
                    <IconCheck className="h-3.5 w-3.5" strokeWidth={2.6} />
                  </span>
                  <span>
                    <span className="block font-semibold text-ink-900">{title}</span>
                    <span className="text-sm text-silver-600">{text}</span>
                  </span>
                </li>
              ))}
            </ul>
            <Link href={`/masuk?next=/akun/saldo&ref=${code}`} className="btn-accent mt-8 w-full justify-center py-3.5">
              Daftar dengan kode ini
              <IconArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <Link href="/masuk" className="btn-accent mt-10">
            Daftar sekarang
            <IconArrowRight className="h-4 w-4" />
          </Link>
        )}
      </div>
    </div>
  );
}
