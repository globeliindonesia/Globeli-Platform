import Link from "next/link";

const TABS = [
  { href: "/admin/users", label: "Staf" },
  { href: "/admin/users/roles", label: "Role & izin" },
] as const;

export function StaffTabs({ active }: { active: (typeof TABS)[number]["href"] }) {
  return (
    <nav className="flex flex-wrap gap-2">
      {TABS.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
            active === t.href ? "bg-ink-900 text-white" : "bg-white text-ink-800 ring-1 ring-silver-200 hover:ring-silver-400"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
