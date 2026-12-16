import Link from "next/link";
import { formatNumber, formatIDR } from "@/lib/money";
import type { MyLoyalty } from "@/lib/loyalty";

const TABS = [
  { href: "/akun", label: "Pesanan & profil" },
  { href: "/akun/poin", label: "Poin & referral" },
  { href: "/akun/saldo", label: "Saldo" },
] as const;

/** Tabs shared by the account pages, with the points / balance summary. `pointValue` = IDR per point (CMS → Loyalty). */
export function AccountNav({
  active,
  loyalty,
  pointValue = 1000,
}: {
  active: (typeof TABS)[number]["href"];
  loyalty: MyLoyalty | null;
  pointValue?: number;
}) {
  return (
    <div data-reveal className="mt-8 space-y-4">
      <nav aria-label="Akun" className="flex gap-1.5 overflow-x-auto rounded-2xl bg-white/80 p-1.5 ring-1 ring-silver-200 backdrop-blur">
        {TABS.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            aria-current={t.href === active ? "page" : undefined}
            className={`shrink-0 rounded-xl px-4 py-2.5 text-sm font-semibold transition duration-300 ${
              t.href === active ? "bg-ink-900 text-white shadow-[0_10px_22px_-14px_rgba(22,22,23,0.8)]" : "text-silver-600 hover:bg-silver-100 hover:text-ink-900"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {loyalty && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Stat
            href="/akun/poin"
            label="Poin"
            value={formatNumber(loyalty.points)}
            hint={`Senilai ${formatIDR(Math.max(loyalty.points, 0) * pointValue)} potongan`}
          />
          <Stat href="/akun/saldo" label="Saldo Borderlink" value={formatIDR(loyalty.wallet_idr)} hint="Top up, bayar, atau cairkan" />
          <Stat
            href="/akun/poin"
            label="Kode referral"
            value={loyalty.referral_code}
            mono
            hint="Ajak teman belanja, dapat poin"
            className="col-span-2 sm:col-span-1"
          />
        </div>
      )}
    </div>
  );
}

function Stat({
  href,
  label,
  value,
  hint,
  mono,
  className = "",
}: {
  href: string;
  label: string;
  value: string;
  hint: string;
  mono?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={`card-float group block min-w-0 rounded-[22px] px-4 py-3.5 transition duration-500 ease-premium hover:-translate-y-0.5 sm:px-5 sm:py-4 ${className}`}
    >
      <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-silver-500 sm:text-xs sm:tracking-[0.2em]">{label}</span>
      <span className={`mt-1 block truncate text-xl font-bold text-ink-900 sm:text-2xl ${mono ? "font-mono tracking-wider" : "font-display"}`}>{value}</span>
      <span className="mt-0.5 block text-xs text-silver-600 group-hover:text-brand-700">{hint}</span>
    </Link>
  );
}
