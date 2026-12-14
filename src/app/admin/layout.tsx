import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { signOut } from "@/app/actions/auth";
import { Sidebar } from "@/components/admin/sidebar";

export const metadata: Metadata = {
  title: { default: "Dashboard", template: "%s · b'OrderLink CMS" },
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const profile = await requireStaff();
  const name = profile.full_name || profile.email || "User";

  return (
    <div className="flex min-h-screen bg-silver-50">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white p-4 md:flex">
        <Link href="/admin" className="mb-8 block px-2">
          <Image
            src="/brand/logo-wordmark-header.png"
            alt="b'OrderLink"
            width={1200}
            height={193}
            priority
            className="h-6 w-auto"
          />
          <span className="mt-2 block text-[10px] font-semibold uppercase tracking-[0.3em] text-silver-500">
            CMS
          </span>
        </Link>
        <Sidebar role={profile.role} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-3">
          <details className="relative md:hidden">
            <summary className="cursor-pointer list-none rounded-lg border border-slate-200 px-3 py-1.5 text-sm">
              Menu
            </summary>
            <div className="absolute left-0 z-10 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
              <Sidebar role={profile.role} />
            </div>
          </details>
          <div className="hidden md:block" />

          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-sm font-medium text-slate-900">{name}</p>
              <p className="text-xs capitalize text-slate-500">{profile.role}</p>
            </div>
            <form action={signOut}>
              <button type="submit" className="btn-secondary">
                Keluar
              </button>
            </form>
          </div>
        </header>

        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
