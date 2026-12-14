import Image from "next/image";
import Link from "next/link";
import { getAccountKind, getCurrentCustomer } from "@/lib/customer";
import { SITE } from "@/lib/site";
import { IconArrowRight, IconMenu, IconUser } from "./icons";

export const NAV_LINKS = [
  { href: "/#layanan", label: "Layanan" },
  { href: "/#cara-kerja", label: "Cara Kerja" },
  { href: "/#rute", label: "Rute" },
  { href: "/katalog", label: "Katalog" },
  { href: "/#faq", label: "FAQ" },
] as const;

export async function SiteHeader() {
  // CMS staff and shoppers are separate accounts: staff get a CMS shortcut, never "Akun saya".
  const kind = await getAccountKind();
  const customer = kind === "customer" ? await getCurrentCustomer() : null;
  const initial = (customer?.full_name || customer?.email || "A").trim().charAt(0).toUpperCase();

  return (
    <header className="sticky top-0 z-40 border-b border-transparent bg-white/70 backdrop-blur-xl transition-[background-color,border-color,box-shadow] duration-500 [[data-scrolled]_&]:border-silver-200/80 [[data-scrolled]_&]:bg-white/85 [[data-scrolled]_&]:shadow-[0_10px_40px_-24px_rgba(22,22,23,0.35)]">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-6 px-5 transition-[height] duration-500 sm:px-8 [[data-scrolled]_&]:h-16">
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
              className="group relative rounded-full px-4 py-2 text-sm font-medium text-ink-700 transition hover:text-ink-900"
            >
              {link.label}
              <span
                aria-hidden
                className="absolute inset-x-4 bottom-1 h-px origin-left scale-x-0 bg-gradient-to-r from-brand-400 to-brand-600 transition-transform duration-500 ease-premium group-hover:scale-x-100"
              />
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Link href="/titip-beli" className="btn-accent hidden sm:inline-flex">
            Min, Beliin Ini Dong!
            <IconArrowRight className="h-4 w-4" />
          </Link>

          {kind === "staff" ? (
            <Link
              href="/admin"
              className="hidden items-center gap-2 rounded-full bg-ink-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-ink-800 md:inline-flex"
            >
              Buka CMS
            </Link>
          ) : kind === "customer" ? (
            <Link
              href="/akun"
              aria-label="Akun saya"
              title="Akun saya"
              className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full ring-2 ring-white shadow-[0_8px_20px_-10px_rgba(22,22,23,0.5)] transition duration-500 ease-premium hover:-translate-y-0.5"
            >
              {customer?.avatar_url ? (
                <Image src={customer.avatar_url} alt="" width={40} height={40} unoptimized className="h-full w-full object-cover" />
              ) : (
                <span className="bg-brand-gradient flex h-full w-full items-center justify-center text-sm font-bold text-white">
                  {initial}
                </span>
              )}
            </Link>
          ) : (
            <Link
              href="/masuk"
              className="hidden items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-ink-800 transition hover:bg-silver-100 md:inline-flex"
            >
              <IconUser className="h-[18px] w-[18px]" />
              Masuk
            </Link>
          )}

          <details className="group relative lg:hidden">
            <summary
              aria-label="Buka menu"
              className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-full border border-silver-300 text-ink-800 transition hover:bg-silver-100 [&::-webkit-details-marker]:hidden"
            >
              <IconMenu className="h-5 w-5" />
            </summary>
            <div className="page-enter absolute right-0 mt-3 w-64 rounded-2xl border border-silver-200 bg-white p-2 shadow-[0_24px_60px_-20px_rgba(22,22,23,0.35)]">
              {NAV_LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="block rounded-xl px-4 py-3 text-sm font-medium text-ink-800 hover:bg-silver-100"
                >
                  {link.label}
                </Link>
              ))}
              <Link
                href={kind === "staff" ? "/admin" : kind === "customer" ? "/akun" : "/masuk"}
                className="block rounded-xl px-4 py-3 text-sm font-medium text-ink-800 hover:bg-silver-100"
              >
                {kind === "staff" ? "Buka CMS" : kind === "customer" ? "Akun saya" : "Masuk / Daftar"}
              </Link>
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
