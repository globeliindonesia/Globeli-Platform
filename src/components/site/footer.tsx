import Image from "next/image";
import Link from "next/link";
import { SITE, formatList, whatsappLink } from "@/lib/site";
import { NAV_LINKS } from "./header";

export function SiteFooter() {
  const wa = whatsappLink("Halo Borderlink, saya mau tanya.");
  const year = new Date().getFullYear();

  return (
    <footer className="relative overflow-hidden bg-ink-900 text-white">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-40 -top-40 h-[28rem] w-[28rem] rounded-full bg-brand-600/20 blur-3xl"
      />
      <div className="relative mx-auto max-w-7xl px-5 pb-10 pt-16 sm:px-8">
        <div className="grid gap-12 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <Image
              src="/brand/icon.png"
              alt={SITE.brand}
              width={512}
              height={512}
              className="h-20 w-20"
            />
            <p className="mt-6 max-w-sm text-sm leading-relaxed text-white/60">
              {SITE.company} membantu orang Indonesia belanja lintas negara, dari
              {" "}{formatList(SITE.routes)} ke Indonesia, dan dari Indonesia untuk
              diaspora di luar negeri.
            </p>
          </div>

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-white/40">
              Jelajahi
            </p>
            <ul className="mt-5 space-y-3 text-sm">
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="text-white/70 transition hover:text-white">
                    {link.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/titip-beli" className="text-white/70 transition hover:text-white">
                  Min, Beliin Ini Dong!
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-white/40">
              Bantuan
            </p>
            <ul className="mt-5 space-y-3 text-sm">
              <li>
                <Link href="/syarat-ketentuan" className="text-white/70 transition hover:text-white">
                  Syarat &amp; Ketentuan
                </Link>
              </li>
              {wa && (
                <li>
                  <a href={wa} target="_blank" rel="noopener" className="text-white/70 transition hover:text-white">
                    WhatsApp
                  </a>
                </li>
              )}
              {SITE.email && (
                <li>
                  <a href={`mailto:${SITE.email}`} className="text-white/70 transition hover:text-white">
                    {SITE.email}
                  </a>
                </li>
              )}
              {SITE.instagram && (
                <li>
                  <a
                    href={`https://instagram.com/${SITE.instagram}`}
                    target="_blank"
                    rel="noopener"
                    className="text-white/70 transition hover:text-white"
                  >
                    Instagram
                  </a>
                </li>
              )}
            </ul>
          </div>
        </div>

        <div className="mt-16 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-white/40 sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} {SITE.company}. Semua hak dilindungi.</p>
          <p className="uppercase tracking-[0.35em]">{SITE.tagline}</p>
        </div>
      </div>
    </footer>
  );
}
