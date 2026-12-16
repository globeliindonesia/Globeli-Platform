import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { signOut } from "@/app/actions/auth";
import { Sidebar } from "@/components/admin/sidebar";
import { IconArrowRight, IconMenu } from "@/components/site/icons";

export const metadata: Metadata = {
  title: { default: "Dashboard", template: "%s · b'OrderLink CMS" },
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const profile = await requireStaff();
  const name = profile.full_name || profile.email || "User";

  return (
    <div className="surface-silver flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 p-3 md:block">
        <div className="card-float flex h-full flex-col rounded-[28px] p-4">
          <Link href="/admin" className="mb-8 block px-2 pt-2">
            <Image
              src="/brand/logo-wordmark-header.png"
              alt="b'OrderLink"
              width={1200}
              height={193}
              priority
              className="h-6 w-auto"
            />
            <span className="mt-3 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.35em] text-silver-500">
              <span className="h-px w-5 bg-gradient-to-r from-brand-400 to-brand-600" />
              CMS
            </span>
          </Link>
          <Sidebar access={{ isOwner: profile.isOwner, permissions: profile.permissions }} />
          <Link
            href="/"
            target="_blank"
            className="mt-auto flex items-center justify-between rounded-2xl bg-silver-100 px-4 py-3 text-xs font-semibold text-ink-800 transition hover:bg-silver-200"
          >
            Lihat website
            <IconArrowRight className="h-4 w-4 -rotate-45 text-brand-600" />
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-transparent bg-white/60 px-5 py-3 backdrop-blur-xl transition [[data-scrolled]_&]:border-silver-200 [[data-scrolled]_&]:bg-white/85 sm:px-8">
          <details className="relative md:hidden">
            <summary className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-full border border-silver-300 text-ink-800 [&::-webkit-details-marker]:hidden">
              <IconMenu className="h-5 w-5" />
            </summary>
            <div className="page-enter absolute left-0 z-10 mt-2 w-64 rounded-2xl border border-silver-200 bg-white p-2 shadow-[0_24px_60px_-20px_rgba(22,22,23,0.35)]">
              <Sidebar access={{ isOwner: profile.isOwner, permissions: profile.permissions }} />
            </div>
          </details>
          <div className="hidden md:block" />

          <div className="flex items-center gap-3">
            <Link href="/admin/account" title="Akun saya" className="group flex items-center gap-3">
              <span className="bg-brand-gradient flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold text-white shadow-[0_8px_18px_-8px_rgba(240,90,0,0.8)]">
                {name.trim().charAt(0).toUpperCase()}
              </span>
              <span className="text-right leading-tight">
                <span className="block text-sm font-semibold text-ink-900 group-hover:text-brand-700">{name}</span>
                <span className="block text-xs text-silver-500">{profile.isOwner ? "Master" : profile.roleName}</span>
              </span>
            </Link>
            <form action={signOut}>
              <button type="submit" className="btn-secondary">
                Keluar
              </button>
            </form>
          </div>
        </header>

        <main className="flex-1 px-5 py-8 sm:px-8">{children}</main>
      </div>
    </div>
  );
}
