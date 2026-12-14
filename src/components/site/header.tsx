import Image from "next/image";
import Link from "next/link";
import { SITE } from "@/lib/site";
import { IconArrowRight, IconMenu } from "./icons";

export const NAV_LINKS = [
  { href: "/#layanan", label: "Layanan" },
  { href: "/#cara-kerja", label: "Cara Kerja" },
  { href: "/#rute", label: "Rute" },
  { href: "/katalog", label: "Katalog" },
  { href: "/#faq", label: "FAQ" },
] as const;

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-silver-200/70 bg-white/80 backdrop-blur-xl">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-6 px-5 sm:px-8">
        <Link href="/" aria-label={`${SITE.brand} beranda`} className="shrink-0">
          <Image
            src="/brand/logo-wordmark-header.png"
            alt={SITE.brand}
            width={1200}
            height={193}
            priority
            className="h-7 w-auto sm:h-8"
          />
        </Link>

        <nav aria-label="Navigasi utama" className="hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-full px-4 py-2 text-sm font-medium text-ink-700 transition hover:bg-silver-100 hover:text-ink-900"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Link href="/titip-beli" className="btn-primary hidden sm:inline-flex">
            Min, Beliin Ini Dong!
            <IconArrowRight className="h-4 w-4" />
          </Link>

          <details className="group relative lg:hidden">
            <summary
              aria-label="Buka menu"
              className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-full border border-silver-300 text-ink-800 transition hover:bg-silver-100 [&::-webkit-details-marker]:hidden"
            >
              <IconMenu className="h-5 w-5" />
            </summary>
            <div className="absolute right-0 mt-3 w-64 rounded-2xl border border-silver-200 bg-white p-2 shadow-[0_24px_60px_-20px_rgba(22,22,23,0.35)]">
              {NAV_LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="block rounded-xl px-4 py-3 text-sm font-medium text-ink-800 hover:bg-silver-100"
                >
                  {link.label}
                </Link>
              ))}
              <Link href="/titip-beli" className="btn-accent mt-2 w-full">
                Min, Beliin Ini Dong!
              </Link>
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
