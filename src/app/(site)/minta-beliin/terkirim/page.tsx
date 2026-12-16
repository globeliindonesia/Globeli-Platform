import type { Metadata } from "next";
import Link from "next/link";
import { IconCheck } from "@/components/site/icons";
import { SITE, whatsappLink } from "@/lib/site";
import { getSiteSettings } from "@/lib/settings";

export const metadata: Metadata = {
  title: "Permintaan terkirim",
  robots: { index: false, follow: false },
};

export default async function RequestSentPage({ searchParams }: PageProps<"/minta-beliin/terkirim">) {
  const { kode, akun } = await searchParams;
  const account = akun === "1";
  const code = typeof kode === "string" && /^BL-[A-Z0-9]{6}$/.test(kode) ? kode : null;
  const settings = await getSiteSettings();
  const wa = whatsappLink(settings.whatsapp, code ? `Halo ${SITE.company}, saya baru mengirim permintaan Minta Beliin dengan kode ${code}.` : undefined);

  return (
    <div className="surface-silver">
      <div className="mx-auto flex max-w-2xl flex-col items-center px-5 py-24 text-center sm:py-32">
        <span className="flex h-20 w-20 items-center justify-center rounded-full bg-brand-gradient text-white shadow-[0_20px_50px_-20px_rgba(240,90,0,0.7)] ring-8 ring-white">
          <IconCheck className="h-9 w-9" strokeWidth={2.4} />
        </span>
        <h1 className="mt-8 text-4xl font-bold tracking-tight text-ink-900 sm:text-5xl">
          Permintaan terkirim.
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-silver-600">
          Terima kasih. Tim {SITE.brand} akan menghubungi Anda <b className="text-ink-900">paling lama 1 hari kerja</b> lewat{" "}
          {account ? "WhatsApp, email, atau chat di akun Anda" : "WhatsApp atau email yang Anda isi"} untuk berdiskusi tentang
          barang pesanan Anda. Setelah detailnya jelas, kami kirim penawaran harga all-in.
        </p>
        <p className="mt-2 text-sm text-silver-500">Konfirmasi pengajuan juga kami kirim ke email Anda.</p>

        {code && (
          <div className="border-silver-sheen mt-10 w-full max-w-sm rounded-[24px] px-8 py-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-silver-500">Kode permintaan</p>
            <p className="mt-2 font-mono text-3xl font-bold tracking-wider text-ink-900">{code}</p>
            <p className="mt-2 text-xs text-silver-600">Simpan kode ini untuk menanyakan status permintaan Anda.</p>
          </div>
        )}

        <div className="mt-10 flex flex-wrap justify-center gap-3">
          {wa && (
            <a href={wa} target="_blank" rel="noopener" className="btn-accent px-6 py-3">
              Hubungi via WhatsApp
            </a>
          )}
          {account && code && (
            <Link href={`/akun/permintaan/${code}`} className="btn-primary px-6 py-3">
              Lihat & chat
            </Link>
          )}
          <Link href="/minta-beliin" className="btn-secondary px-6 py-3">
            Ajukan barang lain
          </Link>
          <Link href="/" className="btn-secondary px-6 py-3">
            Kembali ke beranda
          </Link>
        </div>
      </div>
    </div>
  );
}
