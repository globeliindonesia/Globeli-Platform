import type { Metadata } from "next";
import { IconArrowRight, IconCheck, IconUser } from "@/components/site/icons";
import { Eyebrow } from "@/components/site/ui";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getActiveRoutes } from "@/lib/countries";
import { getCustomerProfile } from "@/lib/customer";
import { formatAddress } from "@/lib/intl-formats";
import { SITE, formatList } from "@/lib/site";
import { RequestForm, type AccountData } from "./request-form";

export const metadata: Metadata = {
  title: "Titip Beli",
  description:
    `Ajukan titip beli: kirim link atau detail barang dari ${formatList(SITE.routes)}, atau dari Indonesia. Kami beri penawaran harga all-in termasuk ongkir.`,
};

export default async function TitipBeliPage({ searchParams }: PageProps<"/titip-beli">) {
  const { tamu, negara } = await searchParams;
  const asGuest = tamu === "1";
  const [routes, profile] = await Promise.all([getActiveRoutes(), getCustomerProfile()]);
  // ?negara=JP preselects the route country (e.g. from the globe on the home page).
  const picked = typeof negara === "string" ? routes.find((r) => r.code === negara.toUpperCase())?.code : undefined;
  const self = picked ? `/titip-beli?negara=${picked}` : "/titip-beli";
  const signedIn = Boolean(profile);
  // Signed-in customers finish their profile first, then just pick saved data.
  if (profile && !profile.customer.profile_completed_at) redirect(`/akun/lengkapi?next=${encodeURIComponent(self)}`);
  const account: AccountData | undefined = profile
    ? {
        full_name: profile.customer.full_name ?? "",
        email: profile.customer.email ?? "",
        phones: profile.phones.map((p) => ({ id: p.id, phone: p.phone, primary: p.is_primary, verified: Boolean(p.verified_at) })),
        addresses: profile.addresses.map((a) => ({
          id: a.id,
          label: a.label,
          recipient: a.recipient_name,
          line: formatAddress(a.country_code, a),
        })),
      }
    : undefined;
  const showChooser = !signedIn && !asGuest;

  return (
    <div className="surface-silver">
      <div className="mx-auto grid max-w-7xl gap-12 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[1fr_1.7fr]">
        <aside data-reveal="left" className="lg:sticky lg:top-28 lg:self-start">
          <Eyebrow align="left">Titip Beli</Eyebrow>
          <h1 className="mt-5 text-4xl font-bold leading-tight tracking-tight text-ink-900 sm:text-5xl">
            Barang apa yang <span className="text-gradient-brand">Anda cari?</span>
          </h1>
          <p className="mt-5 text-lg leading-relaxed text-silver-600">
            Isi form ini. Tim kami menghubungi Anda untuk membahas barangnya, lalu mengirim penawaran harga
            all-in. Gratis, dan tidak mengikat.
          </p>
          <ol className="mt-10 space-y-5">
            {[
              ["Kirim permintaan", "Sekarang, lewat form ini."],
              ["Diskusi dengan tim kami", "Kami hubungi Anda untuk membahas detail barang pesanan."],
              ["Terima penawaran all-in", "Harga barang, jasa, dan ongkir dalam satu angka."],
              ["Setuju, lalu bayar penuh", "Baru setelah itu kami belikan."],
              ["Barang sampai", "Diantar ke alamat. Handcarry: ambil di bandara atau lewat ekspedisi lokal."],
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
          {routes.length === 0 ? (
            <p className="rounded-2xl bg-white p-8 text-silver-600 ring-1 ring-silver-200">
              Form sedang tidak tersedia. Silakan coba beberapa saat lagi.
            </p>
          ) : showChooser ? (
            <Chooser self={self} picked={picked} />
          ) : (
            <>
              {!signedIn && (
                <div data-reveal className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-[22px] border border-brand-200 bg-white/80 px-5 py-4 backdrop-blur">
                  <p className="min-w-[16rem] flex-1 text-sm text-ink-700">
                    <span className="font-semibold text-ink-900">Belanja sebagai tamu.</span> Isi data lengkap di bawah. Punya
                    akun? Masuk agar cukup memilih alamat dan nomor yang tersimpan.
                  </p>
                  <Link href={`/masuk?next=${encodeURIComponent(self)}`} className="btn-secondary shrink-0">
                    Masuk
                  </Link>
                </div>
              )}
              <RequestForm countries={routes.map((r) => ({ code: r.code, name: r.name }))} account={account} initialCountry={picked} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Signed-out visitors choose: sign in (pick saved data) or continue as a guest (type everything). */
function Chooser({ self, picked }: { self: string; picked?: string }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <div data-reveal className="card-float flex flex-col rounded-[28px] p-7 sm:p-8">
        <span className="bg-brand-gradient flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-[0_14px_30px_-12px_rgba(240,90,0,0.75)]">
          <IconUser className="h-6 w-6" />
        </span>
        <h2 className="mt-6 text-xl font-bold text-ink-900">Masuk atau daftar</h2>
        <p className="mt-2 flex-1 text-sm leading-relaxed text-silver-600">
          Dengan Google atau Facebook. Alamat dan nomor HP tersimpan, riwayat pesanan tercatat, dan Anda bisa chat
          langsung dengan tim kami.
        </p>
        <Link href={`/masuk?next=${encodeURIComponent(self)}`} className="btn-accent mt-7 self-start">
          Masuk / Daftar
          <IconArrowRight className="h-4 w-4" />
        </Link>
      </div>
      <div data-reveal style={{ "--reveal-delay": "120ms" } as React.CSSProperties} className="flex flex-col rounded-[28px] border border-silver-300 bg-white/70 p-7 backdrop-blur sm:p-8">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-silver-100 text-ink-700">
          <IconArrowRight className="h-6 w-6" />
        </span>
        <h2 className="mt-6 text-xl font-bold text-ink-900">Lanjut sebagai tamu</h2>
        <p className="mt-2 flex-1 text-sm leading-relaxed text-silver-600">
          Tanpa akun. Isi nama, email, nomor WhatsApp, dan alamat lengkap di form. Kami hubungi lewat WhatsApp atau email.
        </p>
        <Link href={`/titip-beli?tamu=1${picked ? `&negara=${picked}` : ""}`} className="btn-secondary mt-7 self-start">
          Isi form sebagai tamu
        </Link>
      </div>
      <p data-reveal className="text-sm text-silver-600 sm:col-span-2">
        Pernah pesan sebagai tamu? Riwayatnya otomatis masuk ke akun Anda setelah nomor HP utama yang sama diverifikasi.
      </p>
    </div>
  );
}
