import Image from "next/image";
import Link from "next/link";
import { getContent, getContentTokens } from "@/lib/content";
import { SITE } from "@/lib/site";
import { contactLinks, getSiteSettings } from "@/lib/settings";
import { NAV_LINKS } from "./header";
import { Rich } from "./rich-text";
import { SocialLinks } from "./social-links";

export async function SiteFooter() {
  const [settings, footer, tokens] = await Promise.all([getSiteSettings(), getContent("site.footer"), getContentTokens()]);
  const links = contactLinks(settings);
  const year = new Date().getFullYear();

  return (
    <footer className="relative overflow-hidden bg-ink-900 text-white">
      {/* Orange horizon line, echoing the logo gradient. */}
      <span aria-hidden className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand-500 to-transparent" />

      <div className="relative mx-auto max-w-7xl px-5 pb-10 pt-16 sm:px-8">
        <div className="grid gap-12 md:grid-cols-[1.4fr_1fr_1fr]">
          <div data-reveal>
            <Image src="/brand/icon.png" alt={SITE.brand} width={512} height={512} className="h-20 w-20" />
            <p className="mt-6 max-w-sm text-sm leading-relaxed text-white/60">
              <Rich text={footer.about} tokens={tokens} strong="font-semibold text-white" />
            </p>
            <p className="mt-8 text-xs font-bold uppercase tracking-[0.3em] text-white">Hubungi kami</p>
            <SocialLinks links={links} className="mt-4" />
          </div>

          <div data-reveal style={{ "--reveal-delay": "100ms" } as React.CSSProperties}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-white/40">Jelajahi</p>
            <ul className="mt-5 space-y-3 text-sm">
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="text-white/70 transition hover:text-white">
                    {link.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/minta-beliin" className="font-semibold text-brand-400 transition hover:text-brand-300">
                  Min, Beliin Ini Dong!
                </Link>
              </li>
            </ul>
          </div>

          <div data-reveal style={{ "--reveal-delay": "200ms" } as React.CSSProperties}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-white/40">Bantuan</p>
            <ul className="mt-5 space-y-3 text-sm">
              <li>
                <Link href="/akun" className="text-white/70 transition hover:text-white">
                  Akun saya
                </Link>
              </li>
              <li>
                <Link href="/syarat-ketentuan" className="text-white/70 transition hover:text-white">
                  Syarat &amp; Ketentuan
                </Link>
              </li>
              {settings.contact_email && (
                <li>
                  <a href={`mailto:${settings.contact_email}`} className="text-white/70 transition hover:text-white">
                    {settings.contact_email}
                  </a>
                </li>
              )}
            </ul>
          </div>
        </div>

        <div className="mt-16 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-white/40 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} {SITE.company}. Semua hak dilindungi.
          </p>
          <p className="uppercase tracking-[0.35em]">{SITE.tagline}</p>
        </div>
      </div>
    </footer>
  );
}
