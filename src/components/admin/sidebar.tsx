"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { can, type Access } from "@/lib/permissions";
import { CountBadge, useBadges } from "@/components/portal/badges";
import { NAV_ICONS } from "./nav-icons";
import { NAV_GROUPS, NAV_ITEMS } from "./nav";

export function Sidebar({ access, onNavigate }: { access: Access; onNavigate?: () => void }) {
  const pathname = usePathname();
  const badges = useBadges();
  const items = NAV_ITEMS.filter((item) => can(access, item.permission));

  return (
    <nav className="flex flex-col gap-5">
      {NAV_GROUPS.map((group) => {
        const groupItems = items.filter((i) => i.group === group);
        if (groupItems.length === 0) return null;
        return (
          <div key={group}>
            <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.3em] text-silver-500">{group}</p>
            <div className="flex flex-col gap-0.5">
              {groupItems.map((item) => {
                const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
                const Icon = NAV_ICONS[item.icon];
                const count = item.badge ? badges[item.badge] : 0;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onNavigate}
                    className={`group relative flex items-center gap-3 rounded-2xl px-3 py-2 text-sm transition duration-500 ease-premium ${
                      active
                        ? "bg-ink-900 font-semibold text-white shadow-[0_14px_30px_-16px_rgba(22,22,23,0.7)]"
                        : "text-ink-700 hover:translate-x-1 hover:bg-silver-100 hover:text-ink-900"
                    }`}
                  >
                    <span
                      aria-hidden
                      className={`flex h-7 w-7 items-center justify-center rounded-xl transition ${
                        active ? "bg-brand-gradient text-white" : "bg-white text-silver-600 ring-1 ring-silver-200 group-hover:text-brand-600"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="flex-1">{item.label}</span>
                    <CountBadge count={count} />
                    {!item.ready && (
                      <span className="rounded-full bg-silver-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-silver-500">
                        Soon
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );
}
