import Link from "next/link";

const TABS = [
  { href: "/admin/users", label: "Akun" },
  { href: "/admin/users/positions", label: "Jabatan" },
  { href: "/admin/departments", label: "Departemen & akses" },
] as const;

export function StaffTabs({ active }: { active: (typeof TABS)[number]["href"] }) {
  return (
    <nav className="inline-flex flex-wrap gap-1 rounded-full bg-white p-1 ring-1 ring-silver-200">
      {TABS.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
            active === t.href ? "bg-ink-900 text-white shadow-sm" : "text-ink-800 hover:bg-silver-100"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
