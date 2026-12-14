import Image from "next/image";
import Link from "next/link";
import { BoardingPass } from "@/components/site/boarding-pass";
import { FlightPath } from "@/components/site/flight-path";
import {
  IconArrowRight,
  IconBag,
  IconBox,
  IconCheck,
  IconGlobe,
  IconHome,
  IconLink,
  IconPin,
  IconReceipt,
  IconSearch,
  IconShield,
  IconSparkle,
  IconSuitcase,
  IconTag,
  IconTruck,
  IconWallet,
} from "@/components/site/icons";
import { CountryCode, Eyebrow, SectionHeading } from "@/components/site/ui";
import { COUNTRY_HUBS, HOME_COUNTRY, getActiveRoutes, getUpcomingCountries } from "@/lib/countries";
import { SITE, formatList } from "@/lib/site";
import type { Country } from "@/types/database";

export default async function HomePage() {
  const [routes, upcoming] = await Promise.all([getActiveRoutes(), getUpcomingCountries()]);
  const routeNames = formatList(routes.length ? routes.map((r) => r.name) : SITE.routes);

  return (
    <>
      <Hero routes={routes} routeNames={routeNames} />
      <Promises />
      <Services routeNames={routeNames} />
      <Shipping />
      <HowItWorks />
      <Routes routes={routes} upcoming={upcoming} />
      <Audience routeNames={routeNames} />
      <Faq routeNames={routeNames} upcoming={upcoming.map((c) => c.name)} />
      <FinalCta />
    </>
  );
}

/* ------------------------------------------------------------------ Hero */

function Hero({ routes, routeNames }: { routes: Country[]; routeNames: string }) {
  const id = COUNTRY_HUBS[HOME_COUNTRY];
  return (
    <section className="surface-silver relative overflow-hidden">
      <div aria-hidden className="dot-grid absolute inset-0 [mask-image:radial-gradient(ellipse_at_70%_40%,black,transparent_70%)]" />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 top-10 h-[34rem] w-[34rem] rounded-full bg-gradient-to-br from-brand-200/50 via-brand-100/30 to-transparent blur-3xl"
      />

      <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-5 pb-20 pt-14 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:pb-28 lg:pt-20">
        <div>
          <Eyebrow align="left">{SITE.tagline}</Eyebrow>
          <h1 className="mt-6 text-[2.6rem] font-extrabold leading-[1.04] tracking-tight text-ink-900 sm:text-6xl lg:text-[4.2rem]">
            Belanja lintas negara,{" "}
            <span className="text-gradient-brand">semudah di rumah sendiri.</span>
          </h1>
          <div className="mt-6 max-w-xl space-y-4 text-lg leading-relaxed text-silver-600">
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

          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link href="/titip-beli" className="btn-accent px-7 py-3.5 text-base">
              Mau Beli Apa?
              <IconArrowRight className="h-5 w-5" />
            </Link>
            <Link href="/katalog" className="btn-secondary px-6 py-3.5 text-base">
              Lihat Katalog
            </Link>
          </div>

          <ul className="mt-10 grid max-w-xl gap-3 text-sm text-ink-700 sm:grid-cols-3">
            {["Harga all-in", "Dibelikan tim kami", "Reguler atau handcarry"].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-ink-900 text-white">
                  <IconCheck className="h-3 w-3" strokeWidth={2.4} />
                </span>
                {t}
              </li>
            ))}
          </ul>
        </div>

        {/* Visual */}
        <div className="relative mx-auto w-full max-w-[560px]">
          <div aria-hidden className="absolute inset-x-6 top-1/2 h-[120%] -translate-y-1/2 rounded-full border border-silver-300/70" />
          <div aria-hidden className="absolute inset-x-0 top-1/2 h-[62%] -translate-y-1/2 -rotate-12 rounded-[50%] border-2 border-brand-400/40" />
          <FlightPath className="absolute -top-10 left-0 w-[85%] opacity-90" />

          <div className="relative pt-14">
            <p className="relative mb-4 inline-flex items-center gap-2 rounded-full bg-white/95 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.3em] text-ink-800 shadow-[0_10px_30px_-15px_rgba(22,22,23,0.35)] ring-1 ring-silver-200">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-500 opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-brand-500" />
              </span>
              Rute tersedia saat ini
            </p>
            <div className="space-y-4">
              {routes.map((r, i) => {
                const hub = COUNTRY_HUBS[r.code] ?? { hub: r.code, city: r.name };
                const offset = ["", "sm:ml-10 [animation-delay:-2.3s]", "sm:ml-4 [animation-delay:-4.6s]"][i % 3];
                const tilt = ["-rotate-1", "rotate-1", "-rotate-[0.5deg]"][i % 3];
                return (
                  <div key={r.code} className={`animate-float ${offset}`}>
                    <BoardingPass
                      twoWay
                      className={tilt}
                      label="Dua arah"
                      from={{ code: hub.hub, city: r.name }}
                      to={{ code: id.hub, city: "Indonesia" }}
                      detail={`${r.name} → Indonesia  ·  Indonesia → ${r.name}`}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="absolute -bottom-16 left-0 hidden rounded-2xl bg-white/90 px-4 py-3 shadow-[0_20px_40px_-20px_rgba(22,22,23,0.4)] ring-1 ring-silver-200 backdrop-blur sm:block">
            <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-silver-500">Penawaran</p>
            <p className="mt-1 flex items-center gap-2 text-sm font-bold text-ink-900">
              <IconCheck className="h-4 w-4 text-brand-600" strokeWidth={2.4} />
              All-in, termasuk ongkir
            </p>
          </div>
        </div>
      </div>
    </section>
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
        {items.map(({ icon: Icon, title, text }) => (
          <div key={title} className="flex gap-4 py-8 lg:px-8 lg:first:pl-0 lg:last:pr-0">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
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
          title={<>Dua cara belanja, satu standar layanan.</>}
          description="Pilih barang dari katalog kami, atau minta kami belikan barang apa pun yang Anda cari."
        />

        <div className="mt-16 grid gap-6 lg:grid-cols-2">
          <ServiceCard
            number="01"
            icon={IconBag}
            title="Katalog b'OrderLink"
            text={`Barang pilihan yang kami kurasi langsung dari ${routeNames}. Harga sudah final, termasuk ongkir ke Indonesia.`}
            points={["Harga tetap, tanpa hitung-hitungan", "Produk dipilih dan dicek tim kami", "Pesan, bayar, tunggu di rumah"]}
            href="/katalog"
            cta="Lihat katalog"
          />
          <ServiceCard
            number="02"
            icon={IconSearch}
            title="Titip Beli"
            text="Ada barang incaran yang tidak ada di katalog? Kirim link atau detail barangnya. Kami belikan di negara asal dan kirim ke Anda."
            points={["Cukup kirim link atau deskripsi barang", "Penawaran harga all-in sebelum bayar", "Luar negeri ⇄ Indonesia, dua arah"]}
            href="/titip-beli"
            cta="Ajukan titip beli"
            featured
          />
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
  featured = false,
}: {
  number: string;
  icon: typeof IconBag;
  title: string;
  text: string;
  points: string[];
  href: string;
  cta: string;
  featured?: boolean;
}) {
  return (
    <div className="group surface-silver relative overflow-hidden rounded-[28px] p-8 ring-1 ring-silver-200 transition duration-300 hover:-translate-y-1 hover:shadow-[0_40px_80px_-40px_rgba(22,22,23,0.35)] sm:p-10">
      <span
        aria-hidden
        className="pointer-events-none absolute right-8 top-6 select-none text-[6.5rem] font-extrabold leading-none text-transparent [-webkit-text-stroke:1.5px_var(--color-silver-300)]"
      >
        {number}
      </span>
      <div className="relative">
        <span
          className={`flex h-14 w-14 items-center justify-center rounded-2xl ${
            featured ? "bg-gradient-to-br from-brand-400 to-brand-600 text-white" : "bg-ink-900 text-white"
          }`}
        >
          <Icon className="h-6 w-6" />
        </span>
        <h3 className="mt-8 text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">{title}</h3>
        <p className="mt-3 max-w-md leading-relaxed text-silver-600">{text}</p>
        <ul className="mt-8 space-y-3">
          {points.map((p) => (
            <li key={p} className="flex items-center gap-3 text-sm font-medium text-ink-800">
              <IconCheck className="h-4 w-4 text-brand-600" strokeWidth={2.4} />
              {p}
            </li>
          ))}
        </ul>
        <Link
          href={href}
          className="mt-10 inline-flex items-center gap-2 text-sm font-bold text-ink-900 underline-offset-4 transition group-hover:gap-3 hover:underline"
        >
          {cta}
          <IconArrowRight className="h-4 w-4 text-brand-600" />
        </Link>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- Shipping */

function Shipping() {
  return (
    <section className="relative overflow-hidden bg-ink-900 py-24 text-white sm:py-32">
      <div aria-hidden className="pointer-events-none absolute -left-32 top-0 h-[30rem] w-[30rem] rounded-full bg-brand-600/20 blur-3xl" />
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.06)_1px,transparent_1px)] [background-size:22px_22px]" />

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
        <div className="max-w-2xl">
          <Eyebrow tone="light" align="left">Pengiriman</Eyebrow>
          <h2 className="mt-5 text-3xl font-bold tracking-tight sm:text-[2.6rem] sm:leading-[1.1]">
            Pilih cara barang Anda <span className="text-gradient-brand">sampai.</span>
          </h2>
          <p className="mt-4 text-lg leading-relaxed text-white/60">
            Ongkos kirim selalu sudah termasuk dalam penawaran. Anda tinggal memilih yang paling sesuai.
          </p>
        </div>

        <div className="mt-14 grid gap-6 lg:grid-cols-2">
          <div className="rounded-[28px] border border-white/10 bg-white/[0.04] p-8 backdrop-blur sm:p-10">
            <div className="flex items-center justify-between">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10">
                <IconTruck className="h-6 w-6" />
              </span>
              <span className="text-[11px] font-semibold uppercase tracking-[0.3em] text-white/50">Reguler</span>
            </div>
            <h3 className="mt-8 text-2xl font-bold">Forwarder</h3>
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
          </div>

          <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-brand-400 via-brand-500 to-brand-600 p-px">
            <div className="relative h-full rounded-[27px] bg-gradient-to-br from-[#2a1608] via-ink-900 to-ink-900 p-8 sm:p-10">
              <div className="flex items-center justify-between">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-400 to-brand-600">
                  <IconSuitcase className="h-6 w-6" />
                </span>
                <span className="rounded-full bg-gradient-to-r from-brand-400 to-brand-600 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.25em]">
                  Premium
                </span>
              </div>
              <h3 className="mt-8 text-2xl font-bold">Handcarry</h3>
              <p className="mt-3 leading-relaxed text-white/70">
                Dibawa langsung oleh tim Borderlink dalam perjalanan kami. Untuk barang bernilai tinggi,
                rapuh, atau yang Anda perlukan lebih cepat.
              </p>
              <ul className="mt-8 space-y-3 text-sm text-white/85">
                {["Ditangani pribadi, dari toko sampai tangan Anda", "Ideal untuk barang bernilai dan rapuh", "Mengikuti jadwal perjalanan tim kami"].map((p) => (
                  <li key={p} className="flex items-center gap-3">
                    <IconCheck className="h-4 w-4 text-brand-400" strokeWidth={2.4} />
                    {p}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {[
            { icon: IconHome, title: "Diantar ke rumah", text: "Langsung ke alamat Anda." },
            { icon: IconPin, title: "Ketemuan", text: "Serah terima di titik temu yang disepakati." },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex items-center gap-4 rounded-2xl border border-white/10 px-6 py-5">
              <Icon className="h-6 w-6 text-brand-400" />
              <div>
                <p className="font-semibold">{title}</p>
                <p className="text-sm text-white/55">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------- How it works */

function HowItWorks() {
  const steps = [
    { icon: IconLink, title: "Ajukan permintaan", text: "Isi form: barang yang dicari, link toko jika ada, negara asal, dan cara terima." },
    { icon: IconReceipt, title: "Terima penawaran all-in", text: "Kami cek ketersediaan, lalu kirim satu harga final: barang, jasa, dan ongkir." },
    { icon: IconWallet, title: "Bayar di awal", text: "Setuju dengan penawaran? Lakukan pembayaran penuh, lalu kami belikan barangnya." },
    { icon: IconBox, title: "Barang sampai", text: "Diantar ke alamat Anda, atau serah terima langsung di titik temu." },
  ];
  return (
    <section id="cara-kerja" className="scroll-mt-20 bg-silver-50 py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading
          eyebrow="Cara Kerja"
          title="Empat langkah, tanpa ribet."
          description="Kami yang mengurus pembelian, pengiriman, dan komunikasinya. Anda cukup memilih barang."
        />

        <ol className="relative mt-16 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          <span aria-hidden className="absolute left-[12%] right-[12%] top-[52px] hidden border-t-2 border-dashed border-silver-300 lg:block" />
          {steps.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="relative rounded-[24px] bg-white p-7 ring-1 ring-silver-200">
              <div className="flex items-center justify-between">
                <span className="relative flex h-12 w-12 items-center justify-center rounded-full bg-ink-900 text-white ring-8 ring-silver-50">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="font-mono text-sm font-semibold text-silver-400">0{i + 1}</span>
              </div>
              <h3 className="mt-6 text-lg font-bold text-ink-900">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-silver-600">{text}</p>
            </li>
          ))}
        </ol>

        <div className="mt-12 text-center">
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
}: {
  routes: { code: string; name: string; currency: string }[];
  upcoming: { code: string; name: string }[];
}) {
  const id = COUNTRY_HUBS[HOME_COUNTRY];
  return (
    <section id="rute" className="scroll-mt-20 bg-white py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading
          eyebrow="Rute"
          title={
            <>
              Mulai dari {formatList(routes.map((r) => r.name))}.
            </>
          }
          description="Setiap rute berjalan dua arah: belanja dari luar negeri ke Indonesia, atau kirim produk Indonesia untuk diaspora."
        />

        <div className="mt-16 grid gap-6 lg:grid-cols-3">
          {routes.map((r) => {
            const hub = COUNTRY_HUBS[r.code] ?? { hub: r.code, city: r.name };
            return (
              <div key={r.code} className="surface-silver rounded-[28px] p-6 ring-1 ring-silver-200 sm:p-8">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <CountryCode code={r.code} />
                    <span className="text-xl font-bold text-ink-900">{r.name}</span>
                  </div>
                  <span className="text-xs font-semibold uppercase tracking-[0.25em] text-silver-500">
                    {r.currency} ⇄ IDR
                  </span>
                </div>
                <div className="mt-6 space-y-4">
                  <BoardingPass
                    notchClass="bg-[#f3f4f6]"
                    label={`Belanja dari ${r.name}`}
                    from={{ code: hub.hub, city: hub.city }}
                    to={{ code: id.hub, city: "Indonesia" }}
                    detail={`Barang dari toko di ${r.name}, dikirim ke seluruh Indonesia.`}
                  />
                  <BoardingPass
                    notchClass="bg-[#f3f4f6]"
                    label={`Untuk diaspora di ${r.name}`}
                    from={{ code: id.hub, city: "Indonesia" }}
                    to={{ code: hub.hub, city: hub.city }}
                    detail={`Produk Indonesia untuk Anda yang tinggal di ${r.name}.`}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {upcoming.length > 0 && (
          <div className="mt-16">
            <p className="text-center text-[11px] font-semibold uppercase tracking-[0.35em] text-silver-500">
              Segera hadir
            </p>
            <div className="relative mt-6 overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]">
              <div className="flex w-max animate-marquee gap-3">
                {[...upcoming, ...upcoming].map((c, i) => (
                  <span
                    key={`${c.code}-${i}`}
                    className="flex items-center gap-2 rounded-full border border-silver-200 bg-silver-50 px-4 py-2 text-sm font-medium text-ink-700"
                    aria-hidden={i >= upcoming.length}
                  >
                    <CountryCode code={c.code} className="border-silver-200" />
                    {c.name}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/* -------------------------------------------------------------- Audience */

function Audience({ routeNames }: { routeNames: string }) {
  return (
    <section className="surface-silver py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading eyebrow="Untuk Siapa" title="Di mana pun Anda berada." />
        <div className="mt-16 grid gap-6 lg:grid-cols-2">
          <AudienceCard
            tag="Anda di Indonesia"
            title="Belanja langsung dari luar negeri."
            text={`Skincare, camilan, gadget, fashion, hingga barang edisi terbatas dari toko di ${routeNames}, tanpa perlu ke sana.`}
            from="Luar negeri"
            to="Indonesia"
          />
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
    <div
      className={`relative overflow-hidden rounded-[28px] p-8 sm:p-12 ${
        dark ? "bg-ink-900 text-white" : "bg-white ring-1 ring-silver-200"
      }`}
    >
      <IconSparkle
        aria-hidden
        className={`absolute right-8 top-8 h-10 w-10 ${dark ? "text-brand-400/60" : "text-brand-500/40"}`}
      />
      <span
        className={`text-[11px] font-semibold uppercase tracking-[0.3em] ${dark ? "text-brand-400" : "text-brand-700"}`}
      >
        {tag}
      </span>
      <h3 className="mt-5 max-w-sm text-3xl font-bold leading-tight tracking-tight">{title}</h3>
      <p className={`mt-4 max-w-md leading-relaxed ${dark ? "text-white/65" : "text-silver-600"}`}>{text}</p>
      <div className={`mt-10 flex items-center gap-3 text-sm font-semibold ${dark ? "text-white/80" : "text-ink-800"}`}>
        <span>{from}</span>
        <span className="h-px w-12 bg-gradient-to-r from-brand-400 to-brand-600" />
        <IconArrowRight className="-ml-3 h-4 w-4 text-brand-500" />
        <span>{to}</span>
      </div>
    </div>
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
      q: "Barang apa yang tidak bisa dikirim?",
      a: "Barang yang dilarang atau dibatasi oleh negara asal atau tujuan, misalnya produk olahan daging (aturan Taiwan sangat ketat), cairan mudah terbakar, baterai lepas, senjata, dan obat keras. Kami akan memberi tahu saat memeriksa permintaan Anda.",
    },
    {
      q: "Bisakah barang diserahkan dengan ketemuan?",
      a: "Bisa. Pilih “Ketemuan” di form dan tulis kota atau lokasi yang Anda inginkan. Titik temu akan kami sepakati bersama.",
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
          {faqs.map(({ q, a }) => (
            <details key={q} className="group py-6">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-left text-lg font-semibold text-ink-900 [&::-webkit-details-marker]:hidden">
                {q}
                <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-silver-300 transition group-open:rotate-45 group-open:border-brand-500 group-open:bg-brand-500 group-open:text-white">
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </span>
              </summary>
              <p className="mt-4 max-w-2xl leading-relaxed text-silver-600">{a}</p>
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
      <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[36px] bg-gradient-to-br from-brand-400 via-brand-500 to-brand-600 px-8 pb-32 pt-16 text-white sm:px-16 sm:pb-44 sm:pt-20">
        <span
          aria-hidden
          className="pointer-events-none absolute -bottom-6 left-1/2 -translate-x-1/2 select-none whitespace-nowrap text-[4.5rem] font-extrabold leading-none tracking-tight text-transparent [-webkit-text-stroke:1.5px_rgba(255,255,255,0.3)] sm:text-[7rem]"
        >
          BEYOND BORDERS
        </span>
        <Image
          src="/brand/icon.png"
          alt=""
          width={512}
          height={512}
          className="pointer-events-none absolute -right-10 -top-10 hidden h-64 w-64 opacity-20 mix-blend-luminosity brightness-200 lg:block"
        />
        <div className="relative max-w-2xl">
          <h2 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
            Ada barang incaran di luar negeri?
          </h2>
          <p className="mt-4 text-lg text-white/85">
            Ceritakan barangnya. Kami cek, beri penawaran all-in, lalu urus sisanya sampai barang di tangan Anda.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link
              href="/titip-beli"
              className="inline-flex items-center gap-2 rounded-full bg-ink-900 px-7 py-3.5 text-base font-semibold text-white transition hover:bg-ink-700"
            >
              Mulai Titip Beli
              <IconArrowRight className="h-5 w-5" />
            </Link>
            <Link
              href="/katalog"
              className="inline-flex items-center gap-2 rounded-full bg-white px-7 py-3.5 text-base font-semibold text-ink-900 transition hover:bg-silver-100"
            >
              Lihat Katalog
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
