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
import { Paragraphs, Rich, fill, type Tokens } from "@/components/site/rich-text";
import { Eyebrow, Flag, SectionHeading } from "@/components/site/ui";
import { getContent, getContentTokens } from "@/lib/content";
import type { ContentOf } from "@/lib/content/schema";
import { HOME_COUNTRY, getActiveRoutes, getUpcomingCountries, iso3 } from "@/lib/countries";
import { getSiteSettings } from "@/lib/settings";
import { SITE, formatList, whatsappLink } from "@/lib/site";
import type { Country } from "@/types/database";

/** Stagger helper for [data-reveal] elements. */
const delay = (ms: number) => ({ "--reveal-delay": `${ms}ms` }) as CSSProperties;

/** Icons follow the item order; editors can add or remove items, so they cycle. */
const pick = <T,>(list: readonly T[], i: number) => list[i % list.length];

export default async function HomePage() {
  const [routes, upcoming, settings, tokens, hero, promises, services, shipping, how, routeCopy, audience, faq, cta] =
    await Promise.all([
      getActiveRoutes(),
      getUpcomingCountries(),
      getSiteSettings(),
      getContentTokens(),
      getContent("home.hero"),
      getContent("home.promises"),
      getContent("home.services"),
      getContent("home.shipping"),
      getContent("home.how"),
      getContent("home.routes"),
      getContent("home.audience"),
      getContent("home.faq"),
      getContent("home.cta"),
    ]);
  const askLink = whatsappLink(settings.whatsapp, `Halo ${SITE.brand}, apakah bisa minta beliin dari/ke negara lain? Negara: `);

  return (
    <>
      <Hero routes={routes} c={hero} tokens={tokens} />
      <Promises c={promises} tokens={tokens} />
      <Services c={services} tokens={tokens} />
      <Shipping c={shipping} tokens={tokens} />
      <HowItWorks c={how} tokens={tokens} />
      <Routes routes={routes} upcoming={upcoming} askLink={askLink} c={routeCopy} tokens={tokens} />
      <Audience c={audience} tokens={tokens} />
      <Faq c={faq} tokens={tokens} />
      <FinalCta c={cta} tokens={tokens} />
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

function Hero({ routes, c, tokens }: { routes: Country[]; c: ContentOf<"home.hero">; tokens: Tokens }) {
  const title = fill(c.title, tokens);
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
            <Words text={title} />
            <Words text={fill(c.titleAccent, tokens)} offset={title.split(" ").length} className="text-gradient-brand" />
          </h1>
          <div data-reveal style={delay(250)} className="mt-6 max-w-xl space-y-4 text-lg leading-relaxed text-silver-600">
            <Paragraphs text={c.intro} tokens={tokens} />
            {c.diaspora && <Paragraphs text={c.diaspora} tokens={tokens} />}
          </div>

          <div data-reveal style={delay(380)} className="mt-9 flex flex-wrap items-center gap-3">
            <Link href="/minta-beliin" className="btn-accent px-7 py-3.5 text-base">
              {c.ctaPrimary}
              <IconArrowRight className="h-5 w-5" />
            </Link>
            <Link href="/katalog" className="btn-secondary px-6 py-3.5 text-base">
              {c.ctaSecondary}
            </Link>
          </div>

          <ul
            data-reveal
            style={delay(500)}
            className={`mt-10 grid max-w-xl gap-3 text-sm text-ink-700 ${c.checks.length === 2 ? "sm:grid-cols-2" : c.checks.length > 2 ? "sm:grid-cols-3" : ""}`}
          >
            {c.checks.map((t, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="bg-brand-gradient flex h-5 w-5 items-center justify-center rounded-full text-white">
                  <IconCheck className="h-3 w-3" strokeWidth={2.6} />
                </span>
                <Rich text={t} tokens={tokens} />
              </li>
            ))}
          </ul>
        </div>

        {/* Globe: drag to spin, click a country to start a request for it */}
        <div data-reveal="zoom" style={delay(150)} className="relative mx-auto w-full max-w-[620px]">
          <div className="relative mx-auto aspect-square w-full">
            <Globe
              home={{ code: HOME_COUNTRY, name: "Indonesia" }}
              places={routes.map((r) => ({ code: r.code, name: r.name, href: `/minta-beliin?negara=${r.code}` }))}
            />
          </div>
          <p className="mt-1 text-center text-xs font-medium text-silver-500">
            {c.globeHint}
          </p>
        </div>
      </Parallax>
    </section>
  );
}

/* -------------------------------------------------------------- Promises */

const PROMISE_ICONS = [IconTag, IconShield, IconReceipt, IconGlobe];
const LG_COLS: Record<number, string> = { 1: "", 2: "lg:grid-cols-2", 3: "lg:grid-cols-3", 4: "lg:grid-cols-4" };

function Promises({ c, tokens }: { c: ContentOf<"home.promises">; tokens: Tokens }) {
  return (
    <section className="border-y border-silver-200 bg-white">
      <div
        className={`mx-auto grid max-w-7xl divide-silver-200 px-5 sm:px-8 lg:divide-x ${c.items.length > 1 ? "sm:grid-cols-2" : ""} ${LG_COLS[c.items.length] ?? "lg:grid-cols-4"}`}
      >
        {c.items.map(({ title, text }, i) => {
          const Icon = pick(PROMISE_ICONS, i);
          return (
            <div key={i} data-reveal style={delay(i * 90)} className="group flex gap-4 py-8 lg:px-8 lg:first:pl-0 lg:last:pr-0">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100 transition duration-500 ease-premium group-hover:-translate-y-1 group-hover:rotate-[-6deg]">
                <Icon className="h-5 w-5" />
              </span>
              <div>
                <p className="font-bold text-ink-900">{fill(title, tokens)}</p>
                <p className="mt-1 text-sm leading-relaxed text-silver-600">
                  <Rich text={text} tokens={tokens} />
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* -------------------------------------------------------------- Services */

/** Title with an optional orange continuation. */
function Accent({ title, accent, tokens }: { title: string; accent?: string; tokens: Tokens }) {
  return (
    <>
      {fill(title, tokens)}
      {accent && (
        <>
          {" "}
          <span className="text-gradient-brand">{fill(accent, tokens)}</span>
        </>
      )}
    </>
  );
}

function Services({ c, tokens }: { c: ContentOf<"home.services">; tokens: Tokens }) {
  return (
    <section id="layanan" className="scroll-mt-20 bg-white py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading
          eyebrow={c.eyebrow}
          title={<Accent title={c.title} accent={c.titleAccent} tokens={tokens} />}
          description={<Rich text={c.description} tokens={tokens} />}
        />

        <div className="mt-16 grid gap-6 lg:grid-cols-2">
          <div data-reveal="tilt">
            <ServiceCard
              number="01"
              icon={IconBag}
              accent
              title={fill(c.katalogTitle, tokens)}
              text={<Rich text={c.katalogText} tokens={tokens} />}
              points={c.katalogPoints.map((p) => fill(p, tokens))}
              href="/katalog"
              cta={c.katalogCta}
            />
          </div>
          <div data-reveal="tilt" style={delay(140)}>
            <ServiceCard
              number="02"
              icon={IconSearch}
              title={fill(c.titipTitle, tokens)}
              text={<Rich text={c.titipText} tokens={tokens} />}
              points={c.titipPoints.map((p) => fill(p, tokens))}
              href="/minta-beliin"
              cta={c.titipCta}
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
  text: React.ReactNode;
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
            {points.map((p, i) => (
              <li key={i} className="flex items-center gap-3 text-sm font-medium text-ink-800">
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

function Shipping({ c, tokens }: { c: ContentOf<"home.shipping">; tokens: Tokens }) {
  return (
    <section className="relative overflow-hidden bg-[#2b2b2e] py-24 text-white sm:py-32">
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.04)_1px,transparent_1px)] [background-size:22px_22px]" />
      <span aria-hidden className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand-500/70 to-transparent" />

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
        <div data-reveal className="max-w-2xl">
          <Eyebrow tone="light" align="left">{c.eyebrow}</Eyebrow>
          <h2 className="mt-5 text-3xl font-bold tracking-tight sm:text-[2.6rem] sm:leading-[1.1]">
            <Accent title={c.title} accent={c.titleAccent} tokens={tokens} />
          </h2>
          <p className="mt-4 text-lg leading-relaxed text-white/60">
            <Rich text={c.description} tokens={tokens} strong="font-semibold text-white" />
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
                  <span className="text-[11px] font-semibold uppercase tracking-[0.3em] text-white/50">{c.regularBadge}</span>
                </div>
                <h3 className="lift-md mt-8 text-2xl font-bold">{c.regularTitle}</h3>
                <p className="mt-3 leading-relaxed text-white/60">
                  <Rich text={c.regularText} tokens={tokens} strong="font-semibold text-white" />
                </p>
                <ul className="mt-8 space-y-3 text-sm text-white/80">
                  {c.regularPoints.map((p, i) => (
                    <li key={i} className="flex items-center gap-3">
                      <IconCheck className="h-4 w-4 text-brand-400" strokeWidth={2.4} />
                      {fill(p, tokens)}
                    </li>
                  ))}
                </ul>
                <Handover
                  label={c.handoverLabel}
                  options={[{ icon: IconHome, title: c.regularHandoverTitle, text: c.regularHandoverText }]}
                />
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
                      {c.premiumBadge}
                    </span>
                  </div>
                  <h3 className="lift-md mt-8 text-2xl font-bold">{c.premiumTitle}</h3>
                  <p className="mt-3 leading-relaxed text-white/70">
                    <Rich text={c.premiumText} tokens={tokens} strong="font-semibold text-white" />
                  </p>
                  <ul className="mt-8 space-y-3 text-sm text-white/85">
                    {c.premiumPoints.map((p, i) => (
                      <li key={i} className="flex items-center gap-3">
                        <IconCheck className="h-4 w-4 text-brand-400" strokeWidth={2.4} />
                        {fill(p, tokens)}
                      </li>
                    ))}
                  </ul>
                  <Handover
                    label={c.handoverLabel}
                    options={[
                      { icon: IconPin, title: c.airportTitle, text: c.airportText },
                      { icon: IconTruck, title: c.localTitle, text: c.localText },
                    ]}
                  />
                </div>
              </div>
            </Tilt>
          </div>
        </div>

        {c.footnote && (
          <p data-reveal className="mt-8 text-center text-sm text-white/50">
            <Rich text={c.footnote} tokens={tokens} strong="font-semibold text-white/80" />
          </p>
        )}
      </div>
    </section>
  );
}

function Handover({ label, options }: { label: string; options: { icon: typeof IconHome; title: string; text: string }[] }) {
  return (
    <div className="mt-8 border-t border-white/10 pt-6">
      <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-white/40">{label}</p>
      <div className={`mt-4 grid gap-3 ${options.length > 1 ? "sm:grid-cols-2" : ""}`}>
        {options.map(({ icon: Icon, title, text }, i) => (
          <div key={i} className="lift-sm flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3.5">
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

const STEP_ICONS = [IconLink, IconChat, IconReceipt, IconWallet, IconBox, IconGlobe];
const STEP_COLS: Record<number, string> = { 3: "lg:grid-cols-3", 4: "lg:grid-cols-4", 5: "lg:grid-cols-5", 6: "lg:grid-cols-6" };

function HowItWorks({ c, tokens }: { c: ContentOf<"home.how">; tokens: Tokens }) {
  return (
    <section id="cara-kerja" className="scroll-mt-20 bg-silver-50 py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading
          eyebrow={c.eyebrow}
          title={fill(c.title, tokens)}
          description={<Rich text={c.description} tokens={tokens} />}
        />

        <ol className={`relative mt-16 grid gap-5 md:grid-cols-2 ${STEP_COLS[c.steps.length] ?? "lg:grid-cols-5"}`}>
          <span
            aria-hidden
            data-reveal="left"
            className="absolute left-[12%] right-[12%] top-[52px] hidden h-0.5 bg-[linear-gradient(90deg,var(--color-brand-400)_50%,transparent_50%)] bg-[length:12px_2px] lg:block"
          />
          {c.steps.map(({ title, text }, i) => {
            const Icon = pick(STEP_ICONS, i);
            return (
              <li key={i} data-reveal style={delay(i * 120)}>
                <Tilt max={6} className="h-full rounded-[24px]">
                  <div className="card-float h-full rounded-[24px] p-6">
                    <div className="flex items-center justify-between">
                      <span className="bg-brand-gradient lift-lg relative flex h-12 w-12 items-center justify-center rounded-full text-white shadow-[0_14px_28px_-12px_rgba(240,90,0,0.75)] ring-8 ring-white">
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="font-mono text-sm font-semibold text-silver-400">0{i + 1}</span>
                    </div>
                    <h3 className="lift-sm mt-6 text-lg font-bold text-ink-900">{fill(title, tokens)}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-silver-600">
                      <Rich text={text} tokens={tokens} />
                    </p>
                  </div>
                </Tilt>
              </li>
            );
          })}
        </ol>

        <div data-reveal className="mt-12 text-center">
          <Link href="/minta-beliin" className="btn-primary px-7 py-3.5 text-base">
            {c.cta}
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
  c,
  tokens,
}: {
  routes: { code: string; name: string; currency: string }[];
  upcoming: { code: string; name: string }[];
  askLink: string | null;
  c: ContentOf<"home.routes">;
  tokens: Tokens;
}) {
  const home = iso3(HOME_COUNTRY);
  return (
    <section id="rute" className="scroll-mt-20 bg-white py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading
          eyebrow={c.eyebrow}
          title={
            <>
              {fill(c.titlePrefix, tokens)} <span className="text-gradient-brand">{formatList(routes.map((r) => r.name))}.</span>
            </>
          }
          description={<Rich text={c.description} tokens={tokens} />}
        />

        <div className="mt-16 grid gap-6 md:grid-cols-2">
          {routes.map((r, i) => {
            // An odd last card spans the row and shows its two passes side by side.
            const wide = routes.length % 2 === 1 && i === routes.length - 1;
            const own = { ...tokens, nama: r.name };
            return (
              <div key={r.code} data-reveal="tilt" style={delay((i % 2) * 130)} className={wide ? "md:col-span-2" : ""}>
                <Tilt max={5} className="h-full rounded-[28px]">
                  <div className="surface-silver h-full rounded-[28px] p-6 ring-1 ring-silver-200 sm:p-8">
                    <div className="lift-md flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <Flag code={r.code} />
                        <span className="text-xl font-bold text-ink-900">{r.name}</span>
                      </div>
                      <span className="text-xs font-semibold uppercase tracking-[0.25em] text-brand-600">
                        {r.currency} ⇄ IDR
                      </span>
                    </div>
                    <div className={`mt-6 grid gap-4 [transform-style:preserve-3d] ${wide ? "lg:grid-cols-2" : ""}`}>
                      <div className="lift-sm">
                        <BoardingPass
                          notchClass="bg-[#f3f4f6]"
                          label={fill(c.outboundLabel, own)}
                          from={{ code: iso3(r.code), city: r.name }}
                          to={{ code: home, city: "Indonesia" }}
                          detail={fill(c.outboundDetail, own)}
                        />
                      </div>
                      <div className="lift-sm">
                        <BoardingPass
                          notchClass="bg-[#f3f4f6]"
                          label={fill(c.inboundLabel, own)}
                          from={{ code: home, city: "Indonesia" }}
                          to={{ code: iso3(r.code), city: r.name }}
                          detail={fill(c.inboundDetail, own)}
                        />
                      </div>
                    </div>
                  </div>
                </Tilt>
              </div>
            );
          })}
        </div>

        {upcoming.length > 0 && <UpcomingBoard upcoming={upcoming} askLink={askLink} c={c} tokens={tokens} />}
      </div>
    </section>
  );
}

/** Static "next departures" board for countries that are not open yet (no auto-scrolling). */
function UpcomingBoard({
  upcoming,
  askLink,
  c,
  tokens,
}: {
  upcoming: { code: string; name: string }[];
  askLink: string | null;
  c: ContentOf<"home.routes">;
  tokens: Tokens;
}) {
  return (
    <div data-reveal className="mt-20 overflow-hidden rounded-[28px] bg-white ring-1 ring-silver-200 shadow-[0_30px_80px_-40px_rgba(23,23,26,0.25)]">
      <div className="grid lg:grid-cols-[minmax(0,5fr)_minmax(0,9fr)]">
        <div className="surface-silver flex flex-col justify-between gap-8 border-b border-silver-200 p-8 sm:p-10 lg:border-b-0 lg:border-r">
          <div>
            <Eyebrow align="left">{c.upcomingEyebrow}</Eyebrow>
            <h3 className="mt-4 text-3xl font-bold text-ink-900 sm:text-4xl">
              <Accent title={c.upcomingTitle} accent={c.upcomingTitleAccent} tokens={tokens} />
            </h3>
            <p className="mt-4 max-w-sm leading-relaxed text-silver-600">
              <Rich text={c.upcomingText} tokens={tokens} />
            </p>
          </div>
          {askLink && (
            <a href={askLink} target="_blank" rel="noopener noreferrer" className="btn-secondary self-start">
              {c.upcomingCta}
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
            {upcoming.map((country, i) => {
              return (
                <li
                  key={country.code}
                  data-reveal
                  style={delay(80 + i * 45)}
                  className="flex items-center gap-4 border-b border-silver-100 py-3.5"
                >
                  <span className="w-12 font-mono text-lg font-bold tracking-wider text-ink-900">{iso3(country.code)}</span>
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block truncate text-sm font-semibold text-ink-900">{country.name}</span>
                  </span>
                  <span className="flex items-center gap-1.5 rounded-full bg-silver-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.15em] text-silver-600">
                    <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
                    {c.upcomingStatus}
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

function Audience({ c, tokens }: { c: ContentOf<"home.audience">; tokens: Tokens }) {
  return (
    <section className="surface-silver py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading eyebrow={c.eyebrow} title={fill(c.title, tokens)} />
        <div className="mt-16 grid gap-6 lg:grid-cols-2">
          <div data-reveal="left">
            <AudienceCard
              tag={c.localTag}
              title={fill(c.localTitle, tokens)}
              text={<Rich text={c.localText} tokens={tokens} />}
              from={c.localFrom}
              to={c.localTo}
            />
          </div>
          <div data-reveal="right">
            <AudienceCard
              tag={c.abroadTag}
              title={fill(c.abroadTitle, tokens)}
              text={<Rich text={c.abroadText} tokens={tokens} strong="font-semibold text-white" />}
              from={c.abroadFrom}
              to={c.abroadTo}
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
  text: React.ReactNode;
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

function Faq({ c, tokens }: { c: ContentOf<"home.faq">; tokens: Tokens }) {
  return (
    <section id="faq" className="scroll-mt-20 bg-white py-24 sm:py-32">
      <div className="mx-auto grid max-w-7xl gap-12 px-5 sm:px-8 lg:grid-cols-[1fr_1.4fr]">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <SectionHeading
            align="left"
            eyebrow={c.eyebrow}
            title={fill(c.title, tokens)}
            description={<Rich text={c.description} tokens={tokens} />}
          />
        </div>
        <div className="divide-y divide-silver-200 border-y border-silver-200">
          {c.items.map(({ q, a }, i) => (
            <details key={i} data-reveal style={delay(i * 60)} className="group py-6">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-left text-lg font-semibold text-ink-900 transition-colors hover:text-brand-600 [&::-webkit-details-marker]:hidden">
                {fill(q, tokens)}
                <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-silver-300 transition duration-500 ease-premium group-open:rotate-45 group-open:border-transparent group-open:bg-gradient-to-br group-open:from-brand-400 group-open:to-brand-600 group-open:text-white group-open:shadow-[0_10px_22px_-10px_rgba(240,90,0,0.8)]">
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </span>
              </summary>
              <div className="page-enter mt-4 max-w-2xl space-y-3 leading-relaxed text-silver-600">
                <Paragraphs text={a} tokens={tokens} />
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- Final CTA */

function FinalCta({ c, tokens }: { c: ContentOf<"home.cta">; tokens: Tokens }) {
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
              {c.watermark}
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
                {fill(c.title, tokens)}
                {c.titleAccent && (
                  <>
                    {" "}
                    <span className="text-ink-900/90">{fill(c.titleAccent, tokens)}</span>
                  </>
                )}
              </h2>
              <p className="mt-4 text-lg text-white/90">
                <Rich text={c.text} tokens={tokens} strong="font-semibold text-white" />
              </p>
              <div className="mt-9 flex flex-wrap gap-3">
                <Link href="/minta-beliin" className="btn-primary px-7 py-3.5 text-base">
                  {c.ctaPrimary}
                  <IconArrowRight className="h-5 w-5" />
                </Link>
                <Link
                  href="/katalog"
                  className="inline-flex items-center gap-2 rounded-full bg-white px-7 py-3.5 text-base font-semibold text-ink-900 transition duration-500 ease-premium hover:-translate-y-0.5 hover:shadow-[0_16px_32px_-14px_rgba(22,22,23,0.45)]"
                >
                  {c.ctaSecondary}
                </Link>
              </div>
            </div>
          </div>
        </Tilt>
      </div>
    </section>
  );
}
