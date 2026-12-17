"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { signOut } from "@/app/actions/auth";
import { Sidebar } from "@/components/admin/sidebar";
import type { Access } from "@/lib/permissions";
import { RANK_LABELS } from "@/lib/portal/shared";
import { Avatar } from "./avatar";
import { CountBadge, useBadges } from "./badges";
import { IBell, IChat, ILogout, IMenu, ISearch, IUser, IX, IExternal } from "./icons";
import { usePortal } from "./portal-context";
import { PortalClock } from "./time";

/** Top bar: mobile menu, people search, local clock, chat + notification shortcuts with live counts, account menu. */
export function PortalHeader({ access }: { access: Access }) {
  const { me, people } = usePortal();
  const badges = useBadges();
  const router = useRouter();
  const pathname = usePathname();
  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState(false);
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close the mobile drawer whenever the route changes (state adjusted during render, no effect needed).
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setDrawer(false);
    setMenu(false);
  }

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menu]);

  const q = query.trim().toLowerCase();
  const matches = q
    ? people
        .filter((p) => [p.name, p.email, p.username, p.code, p.position].some((v) => v?.toLowerCase().includes(q)))
        .slice(0, 6)
    : [];
  const subtitle = me.rank !== "staff" ? RANK_LABELS[me.rank] : (me.position ?? "Pegawai");

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-transparent bg-white/60 px-4 py-3 backdrop-blur-xl transition [[data-scrolled]_&]:border-silver-200 [[data-scrolled]_&]:bg-white/85 sm:px-8">
        <button
          type="button"
          onClick={() => setDrawer(true)}
          aria-label="Buka menu"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-silver-300 bg-white text-ink-800 md:hidden"
        >
          <IMenu className="h-5 w-5" />
        </button>

        <form
          className="relative max-w-md flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            router.push(`/admin/people${q ? `?q=${encodeURIComponent(query.trim())}` : ""}`);
            setFocused(false);
          }}
        >
          <ISearch className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-silver-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(false), 150)}
            placeholder="Cari pegawai: nama, email, ID…"
            className="h-10 w-full rounded-full border border-silver-200 bg-white/80 pr-4 pl-10 text-sm text-ink-800 outline-none transition placeholder:text-silver-500 focus:border-brand-400 focus:ring-4 focus:ring-brand-100"
          />
          {focused && matches.length > 0 && (
            <div className="page-enter absolute top-12 right-0 left-0 z-40 overflow-hidden rounded-2xl border border-silver-200 bg-white p-1.5 shadow-[0_24px_60px_-20px_rgba(22,22,23,0.35)]">
              {matches.map((p) => (
                <Link
                  key={p.id}
                  href={`/admin/people/${p.id}`}
                  className="flex items-center gap-3 rounded-xl px-3 py-2 transition hover:bg-silver-100"
                >
                  <Avatar person={p} size="sm" />
                  <span className="min-w-0 leading-tight">
                    <span className="block truncate text-sm font-semibold text-ink-900">{p.name}</span>
                    <span className="block truncate text-xs text-silver-500">
                      {p.position ?? "Pegawai"} · {p.code}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          )}
        </form>

        <div className="ml-auto flex items-center gap-2">
          <PortalClock />
          <Link
            href="/admin/chat"
            aria-label="Chat"
            className="relative flex h-10 w-10 items-center justify-center rounded-full border border-silver-200 bg-white text-ink-800 transition hover:-translate-y-0.5 hover:border-silver-300"
          >
            <IChat className="h-5 w-5" />
            <CountBadge count={badges.chats} className="absolute -top-1 -right-1" />
          </Link>
          <Link
            href="/admin/notifications"
            aria-label="Notifikasi"
            className="relative flex h-10 w-10 items-center justify-center rounded-full border border-silver-200 bg-white text-ink-800 transition hover:-translate-y-0.5 hover:border-silver-300"
          >
            <IBell className="h-5 w-5" />
            <CountBadge count={badges.notifications} className="absolute -top-1 -right-1" />
          </Link>

          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenu((m) => !m)}
              className="flex items-center gap-3 rounded-full py-1 pr-1 pl-1 transition hover:bg-white sm:pr-3"
              aria-expanded={menu}
            >
              <Avatar person={me} size="md" />
              <span className="hidden text-left leading-tight sm:block">
                <span className="block max-w-[160px] truncate text-sm font-semibold text-ink-900">{me.name}</span>
                <span className="block text-xs text-silver-500">{subtitle}</span>
              </span>
            </button>
            {menu && (
              <div className="page-enter absolute right-0 z-40 mt-2 w-60 rounded-2xl border border-silver-200 bg-white p-1.5 shadow-[0_24px_60px_-20px_rgba(22,22,23,0.35)]">
                <div className="px-3 py-2.5">
                  <p className="truncate text-sm font-semibold text-ink-900">{me.name}</p>
                  <p className="truncate text-xs text-silver-500">{me.email}</p>
                </div>
                <Link href="/admin/profile" className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-ink-800 hover:bg-silver-100">
                  <IUser className="h-4 w-4 text-silver-600" /> Profil saya
                </Link>
                <Link href={`/admin/people/${me.id}`} className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-ink-800 hover:bg-silver-100">
                  <IExternal className="h-4 w-4 text-silver-600" /> Lihat profil publik
                </Link>
                <form action={signOut}>
                  <button type="submit" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50">
                    <ILogout className="h-4 w-4" /> Keluar
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </header>

      {drawer && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button type="button" aria-label="Tutup menu" onClick={() => setDrawer(false)} className="absolute inset-0 bg-ink-900/30 backdrop-blur-sm" />
          <div className="page-enter absolute inset-y-0 left-0 flex w-72 flex-col overflow-y-auto bg-white p-4 shadow-2xl">
            <div className="mb-6 flex items-center justify-between px-2 pt-1">
              <Image src="/brand/logo-wordmark-header.png" alt="b'OrderLink" width={1200} height={193} className="h-6 w-auto" />
              <button type="button" onClick={() => setDrawer(false)} aria-label="Tutup" className="rounded-full p-2 text-silver-600 hover:bg-silver-100">
                <IX className="h-5 w-5" />
              </button>
            </div>
            <Sidebar access={access} onNavigate={() => setDrawer(false)} />
          </div>
        </div>
      )}
    </>
  );
}
