"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { can, type Access } from "@/lib/permissions";
import { NAV_ITEMS } from "./nav";

export function Sidebar({ access }: { access: Access }) {
  const pathname = usePathname();
  const items = NAV_ITEMS.filter((item) => can(access, item.permission));

  return (
    <nav className="flex flex-col gap-1">
      {items.map((item) => {
        const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`group relative flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm transition duration-500 ease-premium ${
              active
                ? "bg-ink-900 font-semibold text-white shadow-[0_14px_30px_-16px_rgba(22,22,23,0.7)]"
                : "text-ink-700 hover:translate-x-1 hover:bg-silver-100 hover:text-ink-900"
            }`}
          >
            <span
              aria-hidden
              className={`flex h-7 w-7 items-center justify-center rounded-xl text-[13px] transition ${
                active ? "bg-brand-gradient text-white" : "bg-white text-silver-600 ring-1 ring-silver-200 group-hover:text-brand-600"
              }`}
            >
              {item.icon}
            </span>
            <span className="flex-1">{item.label}</span>
            {!item.ready && (
              <span className="rounded-full bg-silver-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-silver-500">
                Soon
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
