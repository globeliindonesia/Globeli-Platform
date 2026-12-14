import type { Metadata } from "next";
import { IconCheck } from "@/components/site/icons";
import { Eyebrow } from "@/components/site/ui";
import Link from "next/link";
import { getActiveRoutes } from "@/lib/countries";
import { getCustomerProfile } from "@/lib/customer";
import { formatAddress } from "@/lib/intl-formats";
import { SITE, formatList } from "@/lib/site";
import { RequestForm, type RequestDefaults } from "./request-form";

export const metadata: Metadata = {
  title: "Titip Beli",
  description:
    `Ajukan titip beli: kirim link atau detail barang dari ${formatList(SITE.routes)}, atau dari Indonesia. Kami beri penawaran harga all-in termasuk ongkir.`,
};

export default async function TitipBeliPage() {
  const [routes, profile] = await Promise.all([getActiveRoutes(), getCustomerProfile()]);
  const userId = profile?.customer.id;
  const incomplete = Boolean(profile && !profile.customer.profile_completed_at);
  const defaults: RequestDefaults | undefined = profile
    ? {
        full_name: profile.customer.full_name ?? "",
        email: profile.customer.email ?? "",
        phones: profile.phones.map((p) => p.phone),
        addresses: profile.addresses.map((a) => ({
          id: a.id,
          label: a.label,
          recipient: a.recipient_name,
          line: formatAddress(a.country_code, a),
          city: a.city ?? a.district ?? "",
        })),
      }
    : undefined;

  return (
    <div className="surface-silver">
      <div className="mx-auto grid max-w-7xl gap-12 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[1fr_1.7fr]">
        <aside data-reveal="left" className="lg:sticky lg:top-28 lg:self-start">
          <Eyebrow align="left">Titip Beli</Eyebrow>
          <h1 className="mt-5 text-4xl font-bold leading-tight tracking-tight text-ink-900 sm:text-5xl">
            Barang apa yang <span className="text-gradient-brand">Anda cari?</span>
          </h1>
          <p className="mt-5 text-lg leading-relaxed text-silver-600">
            Isi form ini. Kami cek barangnya, lalu mengirim penawaran harga all-in lewat WhatsApp.
            Gratis, dan tidak mengikat.
          </p>
          <ol className="mt-10 space-y-5">
            {[
              ["Kirim permintaan", "Sekarang, lewat form ini."],
              ["Terima penawaran all-in", "Harga barang, jasa, dan ongkir dalam satu angka."],
              ["Setuju, lalu bayar penuh", "Baru setelah itu kami belikan."],
              ["Barang sampai", "Diantar ke rumah. Ketemuan (COD) khusus Handcarry."],
            ].map(([title, text], i) => (
              <li key={title} className="flex gap-4">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    i === 0 ? "bg-brand-gradient text-white shadow-[0_10px_22px_-10px_rgba(240,90,0,0.8)]" : "bg-white text-ink-700 ring-1 ring-silver-300"
                  }`}
                >
                  {i === 0 ? <IconCheck className="h-4 w-4" strokeWidth={2.4} /> : i + 1}
                </span>
                <div>
                  <p className="font-semibold text-ink-900">{title}</p>
                  <p className="text-sm text-silver-600">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </aside>

        <div className="relative">
          {routes.length > 0 ? (
            <>
              {!userId && (
                <div data-reveal className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-[22px] border border-brand-200 bg-white/80 px-5 py-4 backdrop-blur">
                  <p className="min-w-[16rem] flex-1 text-sm text-ink-700">
                    <span className="font-semibold text-ink-900">Punya akun?</span> Masuk dengan Google atau Facebook
                    agar data terisi otomatis dan status permintaan bisa dipantau.
                  </p>
                  <Link href="/masuk?next=/titip-beli" className="btn-secondary shrink-0">
                    Masuk
                  </Link>
                </div>
              )}
              {incomplete && (
                <div data-reveal className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-[22px] border border-brand-200 bg-white/80 px-5 py-4 backdrop-blur">
                  <p className="min-w-[16rem] flex-1 text-sm text-ink-700">
                    <span className="font-semibold text-ink-900">Akun Anda belum lengkap.</span> Lengkapi sekali, lalu nomor HP
                    dan alamat bisa langsung dipilih di sini.
                  </p>
                  <Link href="/akun/lengkapi?next=/titip-beli" className="btn-secondary shrink-0">
                    Lengkapi akun
                  </Link>
                </div>
              )}
              <RequestForm countries={routes.map((r) => ({ code: r.code, name: r.name }))} defaults={defaults} />
            </>
          ) : (
            <p className="rounded-2xl bg-white p-8 text-silver-600 ring-1 ring-silver-200">
              Form sedang tidak tersedia. Silakan coba beberapa saat lagi.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
