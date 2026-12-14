import type { Metadata } from "next";
import { IconCheck } from "@/components/site/icons";
import { Eyebrow } from "@/components/site/ui";
import { getActiveRoutes } from "@/lib/countries";
import { SITE, formatList } from "@/lib/site";
import { RequestForm } from "./request-form";

export const metadata: Metadata = {
  title: "Titip Beli",
  description:
    `Ajukan titip beli: kirim link atau detail barang dari ${formatList(SITE.routes)}, atau dari Indonesia. Kami beri penawaran harga all-in termasuk ongkir.`,
};

export default async function TitipBeliPage() {
  const routes = await getActiveRoutes();

  return (
    <div className="surface-silver">
      <div className="mx-auto grid max-w-7xl gap-12 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[1fr_1.7fr]">
        <aside className="lg:sticky lg:top-28 lg:self-start">
          <Eyebrow align="left">Titip Beli</Eyebrow>
          <h1 className="mt-5 text-4xl font-extrabold leading-tight tracking-tight text-ink-900 sm:text-5xl">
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
              ["Barang sampai", "Diantar ke rumah, atau ketemuan."],
            ].map(([title, text], i) => (
              <li key={title} className="flex gap-4">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    i === 0 ? "bg-gradient-to-br from-brand-400 to-brand-600 text-white" : "bg-white text-ink-700 ring-1 ring-silver-300"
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
            <RequestForm countries={routes.map((r) => ({ code: r.code, name: r.name }))} />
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
