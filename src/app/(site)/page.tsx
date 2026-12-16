import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Parallax, Tilt } from "@/components/motion";
import { BoardingPass } from "@/components/site/boarding-pass";
import { Globe } from "@/components/site/globe";
import {
  IconArrowRight,
  IconBag,
  IconBox,
  IconChat,
  IconCheck,
  IconGlobe,
  IconHome,
  IconLink,
  IconPin,
  IconReceipt,
  IconSearch,
  IconShield,
  IconSuitcase,
  IconSwap,
  IconTag,
  IconTruck,
  IconWallet,
} from "@/components/site/icons";
import { CountryCode, Eyebrow, SectionHeading } from "@/components/site/ui";
import { HOME_COUNTRY, getActiveRoutes, getUpcomingCountries, iso3 } from "@/lib/countries";
import { getSiteSettings } from "@/lib/settings";
import { SITE, formatList, whatsappLink } from "@/lib/site";
import type { Country } from "@/types/database";

/** Stagger helper for [data-reveal] elements. */
const delay = (ms: number) => ({ "--reveal-delay": `${ms}ms` }) as CSSProperties;

export default async function HomePage() {
  const [routes, upcoming, settings] = await Promise.all([getActiveRoutes(), getUpcomingCountries(), getSiteSettings()]);
  const askLink = whatsappLink(settings.whatsapp, `Halo ${SITE.brand}, apakah bisa titip beli dari/ke negara lain? Negara: `);
  const routeNames = formatList(routes.length ? routes.map((r) => r.name) : SITE.routes);

  return (
    <>
      <Hero routes={routes} routeNames={routeNames} />
      <Promises />
      <Services routeNames={routeNames} />
      <Shipping />
      <HowItWorks />
      <Routes routes={routes} upcoming={upcoming} askLink={askLink} />
      <Audience routeNames={routeNames} />
      <Faq routeNames={routeNames} upcoming={upcoming.map((c) => c.name)} />
      <FinalCta />
    </>
  );
}

/* ------------------------------------------------------------------ Hero */

function Words({ text, offset = 0, className }: { text: string; offset?: number; className?: string }) {
  return (
    <>
      {text.split(" ").map((w, i) => (
        <span key={i} className={className} style={{ "--i": i + offset } as CSSProperties}>
          {w}&nbsp;
        </span>
      ))}
    </>
  );
}

function Hero({ routes, routeNames }: { routes: Country[]; routeNames: string }) {
  const home = iso3(HOME_COUNTRY);
  const hubs = routes.map((r) => iso3(r.code));
  const chipSpots = [
    "lg:absolute lg:-left-6 lg:top-[14%] depth-3",
    "lg:absolute lg:-right-4 lg:top-[44%] depth-2",
    "lg:absolute lg:left-[6%] lg:bottom-[2%] depth-3",
  ];

  return (
    <section className="surface-silver relative overflow-hidden">
      <div aria-hidden className="dot-grid absolute inset-0 [mask-image:radial-gradient(ellipse_at_70%_40%,black,transparent_70%)]" />
      <div aria-hidden className="pointer-events-none absolute -right-40 -top-40 h-[40rem] w-[40rem] rounded-full bg-brand-200/30 blur-3xl" />

      <Parallax className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 pb-20 pt-12 sm:px-8 lg:grid-cols-[1fr_1.05fr] lg:pb-24 lg:pt-16">
        <div>
          <div data-reveal>
            <Eyebrow align="left">{SITE.tagline}</Eyebrow>
          </div>
          <h1 className="word-rise mt-6 text-[2.6rem] font-bold leading-[1.04] tracking-tight text-ink-900 sm:text-6xl lg:text-[4.1rem]">
            <Words text="Belanja lintas negara," />
            <Words text="semudah di rumah sendiri." offset={3} className="text-gradient-brand" />
          </h1>
          <div data-reveal style={delay(250)} className="mt-6 max-w-xl space-y-4 text-lg leading-relaxed text-silver-600">
            <p>
              Barang incaran <span className="font-semibold text-ink-800">sulit dicari</span> atau{" "}
              <span className="font-semibold text-ink-800">telat masuk Indonesia?</span> Kami belikan langsung
              dari {routeNames}, lalu kirim sampai ke rumah Anda.
            </p>
            <p>
              Tinggal di luar negeri dan kangen produk Indonesia? Kami belikan{" "}
              <span className="font-semibold text-ink-800">kapan saja</span> dan kirim ke tempat Anda.
            </p>
          </div>

          <div data-reveal style={delay(380)} className="mt-9 flex flex-wrap items-center gap-3">
            <Link href="/titip-beli" className="btn-accent px-7 py-3.5 text-base">
              Mau Beli Apa?
              <IconArrowRight className="h-5 w-5" />
            </Link>
            <Link href="/katalog" className="btn-secondary px-6 py-3.5 text-base">
              Lihat Katalog
            </Link>
          </div>

          <ul data-reveal style={delay(500)} className="mt-10 grid max-w-xl gap-3 text-sm text-ink-700 sm:grid-cols-3">
            {["Harga all-in", "Dibelikan tim kami", "Ekspedisi atau handcarry"].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <span className="bg-brand-gradient flex h-5 w-5 items-center justify-center rounded-full text-white">
                  <IconCheck className="h-3 w-3" strokeWidth={2.6} />
                </span>
                {t}
              </li>
            ))}
          </ul>
        </div>

        {/* 3D scene: globe with the open routes, route chips floating at different depths */}
        <div data-reveal="zoom" style={delay(150)} className="relative mx-auto w-full max-w-[600px]">
          <div className="depth-1 relative mx-auto aspect-square w-full max-w-[540px]">
            <div aria-hidden className="absolute inset-[8%] rounded-full border border-silver-300/70" />
            <div aria-hidden className="absolute inset-[2%] animate-spin-slow rounded-full border border-dashed border-silver-300/80" />
            <Globe hubs={hubs} />
          </div>

          <p className="depth-2 absolute left-1/2 top-0 z-10 inline-flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-white/95 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.3em] text-ink-800 shadow-[0_10px_30px_-15px_rgba(22,22,23,0.35)] ring-1 ring-silver-200 lg:left-auto lg:right-4 lg:translate-x-0">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-500 opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-brand-500" />
            </span>
            Rute tersedia saat ini
          </p>

          <ul className="mx-auto mt-4 grid max-w-md gap-3 lg:mt-0 lg:block lg:max-w-none">
            {routes.map((r, i) => {
              return (
                <li key={r.code} className={`${chipSpots[i % 3]} z-10`}>
                  <div className="animate-float" style={{ animationDelay: `${-i * 2.2}s` }}>
                    <RouteChip from={iso3(r.code)} to={home} country={r.name} />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </Parallax>
    </section>
  );
}

function RouteChip({ from, to, country }: { from: string; to: string; country: string }) {
  return (
    <div className="flex items-center gap-4 rounded-2xl bg-white/90 px-4 py-3 shadow-[0_24px_50px_-24px_rgba(22,22,23,0.45)] ring-1 ring-silver-200 backdrop-blur">
      <div className="font-display flex items-center gap-2 font-bold text-ink-900">
        <span className="text-lg">{from}</span>
        <span className="bg-brand-gradient flex h-7 w-7 items-center justify-center rounded-full text-white shadow-[0_8px_18px_-8px_rgba(240,90,0,0.8)]">
          <IconSwap className="h-3.5 w-3.5" />
        </span>
        <span className="text-lg">{to}</span>
      </div>
      <div className="border-l border-dashed border-silver-300 pl-4 text-xs leading-tight">
        <p className="font-semibold text-ink-800">{country} ⇄ Indonesia</p>
        <p className="text-silver-500">Seluruh negeri, dua arah</p>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- Promises */

function Promises() {
  const items = [
    { icon: IconTag, title: "Harga all-in", text: "Barang, jasa, dan ongkir dalam satu angka. Tanpa tagihan susulan." },
    { icon: IconShield, title: "Dibelikan tim kami", text: "Kami belikan langsung dari toko pilihan Anda di negara asal." },
    { icon: IconReceipt, title: "Jelas sebelum bayar", text: "Penawaran tertulis dulu. Anda membayar hanya jika setuju." },
    { icon: IconGlobe, title: "Dua arah", text: "Luar negeri ke Indonesia, dan Indonesia untuk diaspora." },
  ];
  return (
    <section className="border-y border-silver-200 bg-white">
      <div className="mx-auto grid max-w-7xl divide-silver-200 px-5 sm:grid-cols-2 sm:px-8 lg:grid-cols-4 lg:divide-x">
        {items.map(({ icon: Icon, title, text }, i) => (
          <div key={title} data-reveal style={delay(i * 90)} className="group flex gap-4 py-8 lg:px-8 lg:first:pl-0 lg:last:pr-0">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100 transition duration-500 ease-premium group-hover:-translate-y-1 group-hover:rotate-[-6deg]">
              <Icon className="h-5 w-5" />
            </span>
            <div>
              <p className="font-bold text-ink-900">{title}</p>
              <p className="mt-1 text-sm leading-relaxed text-silver-600">{text}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* -------------------------------------------------------------- Services */

function Services({ routeNames }: { routeNames: string }) {
  return (
    <section id="layanan" className="scroll-mt-20 bg-white py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading
          eyebrow="Layanan"
          title={
            <>
              Dua cara belanja, <span className="text-gradient-brand">satu standar layanan.</span>
            </>
          }
          description="Pilih barang dari katalog kami, atau minta kami belikan barang apa pun yang Anda cari."
        />

        <div className="mt-16 grid gap-6 lg:grid-cols-2">
          <div data-reveal="tilt">
            <ServiceCard
              number="01"
              icon={IconBag}
              accent
              title="Katalog b'OrderLink"
              text={`Barang pilihan yang kami kurasi langsung dari ${routeNames}. Harga sudah final, termasuk ongkir ke Indonesia.`}
              points={["Harga tetap, tanpa hitung-hitungan", "Produk dipilih dan dicek tim kami", "Pesan, bayar, tunggu di rumah"]}
              href="/katalog"
              cta="Lihat katalog"
            />
          </div>
          <div data-reveal="tilt" style={delay(140)}>
            <ServiceCard
              number="02"
              icon={IconSearch}
              title="Titip Beli"
              text="Ada barang incaran yang tidak ada di katalog? Kirim link atau detail barangnya. Kami belikan di negara asal dan kirim ke Anda."
              points={["Cukup kirim link atau deskripsi barang", "Penawaran harga all-in sebelum bayar", "Luar negeri ⇄ Indonesia, dua arah"]}
              href="/titip-beli"
              cta="Ajukan titip beli"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

function ServiceCard({
  number,
  icon: Icon,
  title,
  text,
  points,
  href,
  cta,
  accent = false,
}: {
  number: string;
  icon: typeof IconBag;
  title: string;
  text: string;
  points: string[];
  href: string;
  cta: string;
  accent?: boolean;
}) {
  return (
    <Tilt max={5} className="group h-full rounded-[28px]">
      <div className="surface-silver relative h-full overflow-hidden rounded-[28px] p-8 ring-1 ring-silver-200 transition-shadow duration-700 group-hover:shadow-[0_50px_90px_-45px_rgba(22,22,23,0.45)] sm:p-10">
        <span
          aria-hidden
          className="font-display pointer-events-none absolute right-8 top-6 select-none text-[6.5rem] font-bold leading-none text-transparent transition-[-webkit-text-stroke-color] duration-700 [-webkit-text-stroke:1.5px_var(--color-silver-300)] group-hover:[-webkit-text-stroke-color:var(--color-brand-300)]"
        >
          {number}
        </span>
        <div className="relative [transform-style:preserve-3d]">
          <span
            className={`lift-lg flex h-14 w-14 items-center justify-center rounded-2xl text-white ${
              accent ? "bg-brand-gradient shadow-[0_16px_30px_-12px_rgba(240,90,0,0.7)]" : "bg-ink-900 shadow-[0_16px_30px_-14px_rgba(22,22,23,0.7)]"
            }`}
          >
            <Icon className="h-6 w-6" />
          </span>
          <h3 className="lift-md mt-8 text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">{title}</h3>
          <p className="lift-sm mt-3 max-w-md leading-relaxed text-silver-600">{text}</p>
          <ul className="lift-sm mt-8 space-y-3">
            {points.map((p) => (
              <li key={p} className="flex items-center gap-3 text-sm font-medium text-ink-800">
                <IconCheck className="h-4 w-4 text-brand-600" strokeWidth={2.4} />
                {p}
              </li>
            ))}
          </ul>
          <Link
            href={href}
            className="lift-md mt-10 inline-flex items-center gap-2 text-sm font-bold text-ink-900 underline-offset-4 transition-all duration-500 group-hover:gap-3 hover:underline"
          >
            {cta}
            <IconArrowRight className="h-4 w-4 text-brand-600" />
          </Link>
        </div>
      </div>
    </Tilt>
  );
}

/* -------------------------------------------------------------- Shipping */

function Shipping() {
  return (
    <section className="relative overflow-hidden bg-[#2b2b2e] py-24 text-white sm:py-32">
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.04)_1px,transparent_1px)] [background-size:22px_22px]" />
      <span aria-hidden className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand-500/70 to-transparent" />

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
        <div data-reveal className="max-w-2xl">
          <Eyebrow tone="light" align="left">Pengiriman</Eyebrow>
          <h2 className="mt-5 text-3xl font-bold tracking-tight sm:text-[2.6rem] sm:leading-[1.1]">
            Pilih cara barang Anda <span className="text-gradient-brand">sampai.</span>
          </h2>
          <p className="mt-4 text-lg leading-relaxed text-white/60">
            Ongkos kirim selalu sudah termasuk dalam penawaran. Anda tinggal memilih yang paling sesuai.
          </p>
        </div>

        <div className="mt-14 grid gap-6 lg:grid-cols-2">
          <div data-reveal="tilt">
            <Tilt max={5} glare={false} className="h-full rounded-[28px]">
              <div className="h-full rounded-[28px] border border-white/10 bg-black p-8 shadow-[0_40px_80px_-40px_rgba(0,0,0,0.8)] sm:p-10">
                <div className="flex items-center justify-between">
                  <span className="lift-lg flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10">
                    <IconTruck className="h-6 w-6" />
                  </span>
                  <span className="text-[11px] font-semibold uppercase tracking-[0.3em] text-white/50">Reguler</span>
                </div>
                <h3 className="lift-md mt-8 text-2xl font-bold">Ekspedisi</h3>
                <p className="mt-3 leading-relaxed text-white/60">
                  Dikirim melalui mitra ekspedisi internasional. Pilihan paling hemat untuk sebagian besar barang.
                </p>
                <ul className="mt-8 space-y-3 text-sm text-white/80">
                  {["Hemat untuk barang besar atau banyak", "Pengiriman terjadwal dan terlacak", "Ongkir sudah termasuk penawaran"].map((p) => (
                    <li key={p} className="flex items-center gap-3">
                      <IconCheck className="h-4 w-4 text-brand-400" strokeWidth={2.4} />
                      {p}
                    </li>
                  ))}
                </ul>
                <Handover options={[{ icon: IconHome, title: "Diantar ke rumah", text: "Lewat kurir atau jasa ekspedisi sampai alamat Anda." }]} />
              </div>
            </Tilt>
          </div>

          <div data-reveal="tilt" style={delay(140)}>
            <Tilt max={5} glare={false} className="h-full rounded-[28px]">
              {/* Gradient hairline border, the logo orange. */}
              <div className="h-full rounded-[28px] bg-gradient-to-br from-brand-400 via-brand-500/40 to-white/10 p-px shadow-[0_40px_80px_-40px_rgba(0,0,0,0.8)]">
                <div className="relative h-full overflow-hidden rounded-[27px] bg-black p-8 sm:p-10">
                  <div className="flex items-center justify-between">
                    <span className="bg-brand-gradient lift-lg flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-[0_16px_30px_-12px_rgba(240,90,0,0.7)]">
                      <IconSuitcase className="h-6 w-6" />
                    </span>
                    <span className="rounded-full border border-brand-400/60 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.25em] text-brand-400">
                      Premium
                    </span>
                  </div>
                  <h3 className="lift-md mt-8 text-2xl font-bold">Handcarry</h3>
                  <p className="mt-3 leading-relaxed text-white/70">
                    Dibawa langsung oleh tim Borderlink dalam perjalanan kami. Untuk barang bernilai tinggi, rapuh,
                    atau yang Anda perlukan lebih cepat.
                  </p>
                  <ul className="mt-8 space-y-3 text-sm text-white/85">
                    {["Ditangani pribadi, dari toko sampai bandara tujuan", "Ideal untuk barang bernilai dan rapuh", "Mengikuti jadwal perjalanan tim kami"].map((p) => (
                      <li key={p} className="flex items-center gap-3">
                        <IconCheck className="h-4 w-4 text-brand-400" strokeWidth={2.4} />
                        {p}
                      </li>
                    ))}
                  </ul>
                  <Handover
                    options={[
                      { icon: IconPin, title: "Ambil di bandara", text: "Langsung di bandara tujuan, misalnya Soekarno-Hatta atau Taoyuan." },
                      { icon: IconTruck, title: "Ekspedisi lokal", text: "Dari bandara, kami teruskan ke alamat Anda." },
                    ]}
                  />
                </div>
              </div>
            </Tilt>
          </div>
        </div>

        <p data-reveal className="mt-8 text-center text-sm text-white/50">
          Ambil langsung hanya di bandara tujuan dan hanya untuk Handcarry: Soekarno-Hatta di Indonesia, Changi di Singapura, Taoyuan di Taiwan, Sydney di Australia, Chek Lap Kok di Hong Kong. Pengiriman ekspedisi selalu diantar ke alamat Anda. Semua pembayaran lunas di awal, tidak ada COD.
        </p>
      </div>
    </section>
  );
}

function Handover({ options }: { options: { icon: typeof IconHome; title: string; text: string }[] }) {
  return (
    <div className="mt-8 border-t border-white/10 pt-6">
      <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-white/40">Cara terima</p>
      <div className={`mt-4 grid gap-3 ${options.length > 1 ? "sm:grid-cols-2" : ""}`}>
        {options.map(({ icon: Icon, title, text }) => (
          <div key={title} className="lift-sm flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3.5">
            <Icon className="h-5 w-5 shrink-0 text-white/70" />
            <div>
              <p className="text-sm font-semibold">{title}</p>
              <p className="text-xs text-white/55">{text}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------- How it works */

function HowItWorks() {
  const steps = [
    { icon: IconLink, title: "Kirim permintaan", text: "Isi form: barang yang dicari, foto, link toko jika ada, negara asal, dan cara terima." },
    { icon: IconChat, title: "Diskusi dengan tim kami", text: "Tim kami menghubungi Anda lewat WhatsApp, email, atau chat untuk membahas detail barang pesanan." },
    { icon: IconReceipt, title: "Terima penawaran all-in", text: "Setelah detail jelas, kami kirim satu harga final: barang, jasa, dan ongkir." },
    { icon: IconWallet, title: "Bayar di awal", text: "Setuju dengan penawaran? Lakukan pembayaran penuh, lalu kami belikan barangnya." },
    { icon: IconBox, title: "Barang sampai", text: "Diantar ke alamat Anda. Untuk Handcarry, bisa juga diambil langsung di bandara tujuan." },
  ];
  return (
    <section id="cara-kerja" className="scroll-mt-20 bg-silver-50 py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading
          eyebrow="Cara Kerja"
          title="Lima langkah, tanpa ribet."
          description="Kami yang mengurus pembelian, pengiriman, dan komunikasinya. Anda cukup memilih barang."
        />

        <ol className="relative mt-16 grid gap-5 md:grid-cols-2 lg:grid-cols-5">
          <span
            aria-hidden
            data-reveal="left"
            className="absolute left-[12%] right-[12%] top-[52px] hidden h-0.5 bg-[linear-gradient(90deg,var(--color-brand-400)_50%,transparent_50%)] bg-[length:12px_2px] lg:block"
          />
          {steps.map(({ icon: Icon, title, text }, i) => (
            <li key={title} data-reveal style={delay(i * 120)}>
              <Tilt max={6} className="h-full rounded-[24px]">
                <div className="card-float h-full rounded-[24px] p-6">
                  <div className="flex items-center justify-between">
                    <span className="bg-brand-gradient lift-lg relative flex h-12 w-12 items-center justify-center rounded-full text-white shadow-[0_14px_28px_-12px_rgba(240,90,0,0.75)] ring-8 ring-white">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="font-mono text-sm font-semibold text-silver-400">0{i + 1}</span>
                  </div>
                  <h3 className="lift-sm mt-6 text-lg font-bold text-ink-900">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-silver-600">{text}</p>
                </div>
              </Tilt>
            </li>
          ))}
        </ol>

        <div data-reveal className="mt-12 text-center">
          <Link href="/titip-beli" className="btn-primary px-7 py-3.5 text-base">
            Ajukan permintaan sekarang
            <IconArrowRight className="h-5 w-5" />
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- Routes */

function Routes({
  routes,
  upcoming,
  askLink,
}: {
  routes: { code: string; name: string; currency: string }[];
  upcoming: { code: string; name: string }[];
  askLink: string | null;
}) {
  const home = iso3(HOME_COUNTRY);
  return (
    <section id="rute" className="scroll-mt-20 bg-white py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading
          eyebrow="Rute"
          title={
            <>
              Mulai dari <span className="text-gradient-brand">{formatList(routes.map((r) => r.name))}.</span>
            </>
          }
          description="Setiap rute mencakup seluruh negeri, bukan hanya satu kota, dan berjalan dua arah: belanja dari luar negeri ke Indonesia, atau kirim produk Indonesia untuk diaspora."
        />

        <div className={`mt-16 grid gap-6 ${routes.length % 3 === 0 ? "lg:grid-cols-3" : "md:grid-cols-2"}`}>
          {routes.map((r, i) => {
            return (
              <div key={r.code} data-reveal="tilt" style={delay(i * 130)}>
                <Tilt max={5} className="h-full rounded-[28px]">
                  <div className="surface-silver h-full rounded-[28px] p-6 ring-1 ring-silver-200 sm:p-8">
                    <div className="lift-md flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <CountryCode code={r.code} />
                        <span className="text-xl font-bold text-ink-900">{r.name}</span>
                      </div>
                      <span className="text-xs font-semibold uppercase tracking-[0.25em] text-brand-600">
                        {r.currency} ⇄ IDR
                      </span>
                    </div>
                    <div className="mt-6 space-y-4 [transform-style:preserve-3d]">
                      <div className="lift-sm">
                        <BoardingPass
                          notchClass="bg-[#f3f4f6]"
                          label={`Belanja dari ${r.name}`}
                          from={{ code: iso3(r.code), city: r.name }}
                          to={{ code: home, city: "Indonesia" }}
                          detail={`Barang dari toko di ${r.name}, dikirim ke seluruh Indonesia.`}
                        />
                      </div>
                      <div className="lift-sm">
                        <BoardingPass
                          notchClass="bg-[#f3f4f6]"
                          label={`Untuk diaspora di ${r.name}`}
                          from={{ code: home, city: "Indonesia" }}
                          to={{ code: iso3(r.code), city: r.name }}
                          detail={`Produk Indonesia untuk Anda yang tinggal di ${r.name}.`}
                        />
                      </div>
                    </div>
                  </div>
                </Tilt>
              </div>
            );
          })}
        </div>

        {upcoming.length > 0 && <UpcomingBoard upcoming={upcoming} askLink={askLink} />}
      </div>
    </section>
  );
}

/** Static "next departures" board for countries that are not open yet (no auto-scrolling). */
function UpcomingBoard({ upcoming, askLink }: { upcoming: { code: string; name: string }[]; askLink: string | null }) {
  return (
    <div data-reveal className="mt-20 overflow-hidden rounded-[28px] bg-white ring-1 ring-silver-200 shadow-[0_30px_80px_-40px_rgba(23,23,26,0.25)]">
      <div className="grid lg:grid-cols-[minmax(0,5fr)_minmax(0,9fr)]">
        <div className="surface-silver flex flex-col justify-between gap-8 border-b border-silver-200 p-8 sm:p-10 lg:border-b-0 lg:border-r">
          <div>
            <Eyebrow align="left">Segera hadir</Eyebrow>
            <h3 className="mt-4 text-3xl font-bold text-ink-900 sm:text-4xl">
              Rute <span className="text-gradient-brand">berikutnya.</span>
            </h3>
            <p className="mt-4 max-w-sm leading-relaxed text-silver-600">
              Kami membuka rute baru secara bertahap, satu per satu dan dua arah dengan Indonesia. Negara yang Anda tuju belum
              ada? Tanyakan saja, kami cek kemungkinannya.
            </p>
          </div>
          {askLink && (
            <a href={askLink} target="_blank" rel="noopener noreferrer" className="btn-secondary self-start">
              Tanya rute lain
              <IconArrowRight className="h-4 w-4" />
            </a>
          )}
        </div>

        <div className="p-6 sm:p-8">
          <div className="flex items-center justify-between border-b border-dashed border-silver-300 pb-4 text-[10px] font-semibold uppercase tracking-[0.3em] text-silver-500">
            <span className="flex items-center gap-2">
              <IconSwap className="h-3.5 w-3.5 text-brand-600" />
              Ke &amp; dari {iso3(HOME_COUNTRY)}
            </span>
            <span>Status</span>
          </div>
          <ul className="grid gap-x-8 sm:grid-cols-2">
            {upcoming.map((c, i) => {
              return (
                <li
                  key={c.code}
                  data-reveal
                  style={delay(80 + i * 45)}
                  className="flex items-center gap-4 border-b border-silver-100 py-3.5"
                >
                  <span className="w-12 font-mono text-lg font-bold tracking-wider text-ink-900">{iso3(c.code)}</span>
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block truncate text-sm font-semibold text-ink-900">{c.name}</span>
                  </span>
                  <span className="flex items-center gap-1.5 rounded-full bg-silver-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.15em] text-silver-600">
                    <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
                    Segera
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- Audience */

function Audience({ routeNames }: { routeNames: string }) {
  return (
    <section className="surface-silver py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading eyebrow="Untuk Siapa" title="Di mana pun Anda berada." />
        <div className="mt-16 grid gap-6 lg:grid-cols-2">
          <div data-reveal="left">
            <AudienceCard
              tag="Anda di Indonesia"
              title="Belanja langsung dari luar negeri."
              text={`Skincare, camilan, gadget, fashion, hingga barang edisi terbatas dari toko di ${routeNames}, tanpa perlu ke sana.`}
              from="Luar negeri"
              to="Indonesia"
            />
          </div>
          <div data-reveal="right">
            <AudienceCard
              tag="Anda di luar negeri"
              title="Rasa rumah, dikirim ke perantauan."
              text="Untuk PMI, pelajar, dan diaspora Indonesia: produk favorit dari tanah air, dikirim sesuai aturan negara tujuan."
              from="Indonesia"
              to="Luar negeri"
              dark
            />
          </div>
        </div>
      </div>
    </section>
  );
}

function AudienceCard({
  tag,
  title,
  text,
  from,
  to,
  dark = false,
}: {
  tag: string;
  title: string;
  text: string;
  from: string;
  to: string;
  dark?: boolean;
}) {
  return (
    <Tilt max={4} className="h-full rounded-[28px]">
      <div
        className={`relative h-full overflow-hidden rounded-[28px] p-8 sm:p-12 ${
          dark ? "bg-ink-900 text-white" : "bg-white ring-1 ring-silver-200"
        }`}
      >
        <span aria-hidden className="absolute inset-x-12 top-0 h-px bg-gradient-to-r from-transparent via-brand-500 to-transparent" />
        <span className={`relative text-[11px] font-semibold uppercase tracking-[0.3em] ${dark ? "text-brand-400" : "text-brand-600"}`}>
          {tag}
        </span>
        <h3 className="lift-md relative mt-5 max-w-sm text-3xl font-bold leading-tight tracking-tight">{title}</h3>
        <p className={`relative mt-4 max-w-md leading-relaxed ${dark ? "text-white/65" : "text-silver-600"}`}>{text}</p>
        <div className={`lift-sm relative mt-10 flex items-center gap-3 text-sm font-semibold ${dark ? "text-white/80" : "text-ink-800"}`}>
          <span>{from}</span>
          <span className="h-px w-12 bg-gradient-to-r from-brand-400 to-brand-600" />
          <IconArrowRight className="-ml-3 h-4 w-4 text-brand-500" />
          <span>{to}</span>
        </div>
      </div>
    </Tilt>
  );
}

/* ------------------------------------------------------------------- FAQ */

function Faq({ routeNames, upcoming }: { routeNames: string; upcoming: string[] }) {
  const faqs = [
    {
      q: "Apa bedanya Katalog dan Titip Beli?",
      a: "Katalog berisi barang pilihan kami dengan harga final yang sudah termasuk ongkir, jadi Anda bisa langsung pesan. Titip Beli untuk barang lain yang Anda cari sendiri: kirim link atau deskripsinya, lalu kami beri penawaran harga.",
    },
    {
      q: "Apakah harga sudah termasuk ongkos kirim?",
      a: "Ya. Harga katalog dan penawaran titip beli adalah harga all-in: harga barang, jasa Borderlink, dan ongkos kirim. Rincian yang termasuk selalu dituliskan di penawaran sebelum Anda membayar.",
    },
    {
      q: "Kapan saya membayar?",
      a: "Setelah Anda menyetujui penawaran. Pembayaran dilakukan penuh di awal, lalu kami membelikan barangnya. Tidak ada biaya apa pun sebelum Anda setuju.",
    },
    {
      q: "Bagaimana jika barang ternyata tidak tersedia?",
      a: "Kami akan menghubungi Anda untuk menawarkan pengganti, atau mengembalikan dana Anda jika tidak ada pengganti yang cocok.",
    },
    {
      q: "Apa itu layanan handcarry?",
      a: "Handcarry adalah layanan premium: barang dibawa langsung oleh tim Borderlink dalam perjalanan kami, bukan lewat ekspedisi. Cocok untuk barang bernilai tinggi atau rapuh. Waktunya mengikuti jadwal perjalanan tim.",
    },
    {
      q: "Bisakah saya mengambil barang langsung?",
      a: "Bisa, khusus layanan Handcarry, dan hanya di bandara tujuan: Soekarno-Hatta (Indonesia), Changi (Singapura), Taoyuan (Taiwan), Sydney (Australia), atau Chek Lap Kok (Hong Kong). Pilih “Ambil di bandara” di form; waktu dan titik temunya kami atur bersama sesuai jadwal penerbangan tim. Kalau tidak bisa ke bandara, pilih “Diteruskan ke ekspedisi lokal”: dari bandara kami kirim ke alamat Anda. Ini bukan COD, pembayaran tetap lunas di awal. Pengiriman reguler lewat ekspedisi selalu diantar ke alamat Anda.",
    },
    {
      q: "Barang apa yang tidak bisa dikirim?",
      a: "Barang yang dilarang atau dibatasi oleh negara asal atau tujuan, misalnya produk olahan daging (aturan Taiwan sangat ketat), cairan mudah terbakar, baterai lepas, senjata, dan obat keras. Kami akan memberi tahu saat memeriksa permintaan Anda.",
    },
    {
      q: "Perlukah saya membuat akun?",
      a: "Tidak wajib. Tapi dengan masuk lewat Google atau Facebook, data diri dan alamat Anda tersimpan, form terisi otomatis, dan status setiap permintaan bisa Anda pantau di halaman Akun.",
    },
    {
      q: "Apakah akan ada negara lain?",
      a: upcoming.length
        ? `Ya. Setelah ${routeNames}, kami berencana membuka ${formatList(upcoming)}.`
        : "Ya, rute baru akan diumumkan di halaman ini.",
    },
  ];

  return (
    <section id="faq" className="scroll-mt-20 bg-white py-24 sm:py-32">
      <div className="mx-auto grid max-w-7xl gap-12 px-5 sm:px-8 lg:grid-cols-[1fr_1.4fr]">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <SectionHeading
            align="left"
            eyebrow="FAQ"
            title="Pertanyaan yang sering diajukan."
            description="Belum menemukan jawabannya? Tulis pertanyaan Anda di kolom catatan saat mengajukan titip beli."
          />
        </div>
        <div className="divide-y divide-silver-200 border-y border-silver-200">
          {faqs.map(({ q, a }, i) => (
            <details key={q} data-reveal style={delay(i * 60)} className="group py-6">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-left text-lg font-semibold text-ink-900 transition-colors hover:text-brand-600 [&::-webkit-details-marker]:hidden">
                {q}
                <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-silver-300 transition duration-500 ease-premium group-open:rotate-45 group-open:border-transparent group-open:bg-gradient-to-br group-open:from-brand-400 group-open:to-brand-600 group-open:text-white group-open:shadow-[0_10px_22px_-10px_rgba(240,90,0,0.8)]">
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </span>
              </summary>
              <p className="page-enter mt-4 max-w-2xl leading-relaxed text-silver-600">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- Final CTA */

function FinalCta() {
  return (
    <section className="bg-white px-5 pb-24 sm:px-8 sm:pb-32">
      <div data-reveal="tilt" className="mx-auto max-w-7xl">
        <Tilt max={3} className="rounded-[36px]">
          <div className="bg-brand-gradient relative overflow-hidden rounded-[36px] px-8 pb-32 pt-16 text-white shadow-[0_60px_120px_-60px_rgba(240,90,0,0.8)] sm:px-16 sm:pb-44 sm:pt-20">
            <div aria-hidden className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.18)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_65%)]" />
            <span
              aria-hidden
              className="font-display pointer-events-none absolute -bottom-6 left-1/2 -translate-x-1/2 select-none whitespace-nowrap text-[4.5rem] font-bold leading-none tracking-tight text-transparent [-webkit-text-stroke:1.5px_rgba(255,255,255,0.32)] sm:text-[7rem]"
            >
              BEYOND BORDERS
            </span>
            <div className="lift-lg pointer-events-none absolute right-14 top-12 hidden lg:block">
              <div className="animate-float">
                <Image
                  src="/brand/icon.png"
                  alt=""
                  width={512}
                  height={512}
                  className="h-48 w-48 opacity-30 mix-blend-luminosity brightness-200"
                />
              </div>
            </div>
            <div className="lift-md relative max-w-2xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.35em] text-white/85">{SITE.tagline}</p>
              <h2 className="mt-5 text-3xl font-bold leading-tight tracking-tight sm:text-5xl">
                Ada barang incaran <span className="text-ink-900/90">di luar negeri?</span>
              </h2>
              <p className="mt-4 text-lg text-white/90">
                Ceritakan barangnya. Kami cek, beri penawaran all-in, lalu urus sisanya sampai barang di tangan Anda.
              </p>
              <div className="mt-9 flex flex-wrap gap-3">
                <Link href="/titip-beli" className="btn-primary px-7 py-3.5 text-base">
                  Min, Beliin Ini Dong!
                  <IconArrowRight className="h-5 w-5" />
                </Link>
                <Link
                  href="/katalog"
                  className="inline-flex items-center gap-2 rounded-full bg-white px-7 py-3.5 text-base font-semibold text-ink-900 transition duration-500 ease-premium hover:-translate-y-0.5 hover:shadow-[0_16px_32px_-14px_rgba(22,22,23,0.45)]"
                >
                  Lihat Katalog
                </Link>
              </div>
            </div>
          </div>
        </Tilt>
      </div>
    </section>
  );
}
