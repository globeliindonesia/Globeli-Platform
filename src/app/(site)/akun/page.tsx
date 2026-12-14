import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { IconArrowRight } from "@/components/site/icons";
import { Eyebrow } from "@/components/site/ui";
import { createClient } from "@/lib/supabase/server";
import { getCountries } from "@/lib/countries";
import { formatAddress, formatPhone } from "@/lib/intl-formats";
import { getCurrentCustomer, getUserId } from "@/lib/customer";
import { REQUEST_STATUS_LABELS, STATUS_STYLES } from "@/lib/requests";
import type { Customer, RequestItem } from "@/types/database";
import { signOutCustomer } from "../masuk/actions";
import { AccountForm } from "./account-form";
import { AvatarUploader } from "./avatar-uploader";

export const metadata: Metadata = { title: "Akun saya", robots: { index: false, follow: false } };

export default async function AccountPage() {
  const userId = await getUserId();
  if (!userId) redirect("/masuk?next=/akun");

  const supabase = await createClient();
  const [customerRow, countries, { data: requests }] = await Promise.all([
    getCurrentCustomer(),
    getCountries(),
    supabase
      .from("shopping_requests")
      .select("code, status, created_at, origin_country, destination_country, items, shipping_method")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const customer: Customer = customerRow ?? {
    id: userId,
    full_name: null,
    email: null,
    phone: null,
    address: null,
    city: null,
    postal_code: null,
    country_code: null,
    avatar_url: null,
    address_line2: null,
    birth_date: null,
    birth_place: null,
    district: null,
    province: null,
    created_at: "",
    updated_at: "",
  };
  const countryName = (code: string) => countries.find((c) => c.code === code)?.name ?? code;
  const missing = [!customer.phone && "nomor HP", !customer.address && "alamat"].filter(Boolean) as string[];
  const initial = (customer.full_name || customer.email || "?").trim().charAt(0).toUpperCase();

  return (
    <div className="surface-silver">
      <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
        <div data-reveal className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <Eyebrow align="left">Akun saya</Eyebrow>
            <h1 className="font-display mt-3 text-4xl font-bold tracking-tight text-ink-900 sm:text-5xl">
              Halo, <span className="text-gradient-brand">{customer.full_name?.split(" ")[0] || "Kak"}.</span>
            </h1>
            {(customer.phone || customer.address) && (
              <p className="mt-3 max-w-xl text-sm text-silver-600">
                {[formatPhone(customer.phone), customer.address && formatAddress(customer.country_code, customer)]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
          </div>
          <form action={signOutCustomer}>
            <button className="btn-secondary">Keluar</button>
          </form>
        </div>

        {missing.length > 0 && (
          <p data-reveal className="mt-8 rounded-2xl border border-brand-200 bg-brand-50 px-5 py-4 text-sm text-brand-700">
            Lengkapi {missing.join(" dan ")} Anda agar form titip beli terisi otomatis.
          </p>
        )}

        <div className="mt-10 grid gap-8 lg:grid-cols-[1.35fr_1fr]">
          <section data-reveal className="card-float rounded-[28px] p-6 sm:p-9">
            <AvatarUploader userId={userId} avatarUrl={customer.avatar_url} initial={initial} />
            <div className="my-8 h-px bg-silver-200" />
            <AccountForm customer={customer} />
          </section>

          <section data-reveal style={{ "--reveal-delay": "120ms" } as React.CSSProperties} className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold tracking-tight text-ink-900">Permintaan saya</h2>
              <Link href="/titip-beli" className="text-sm font-semibold text-brand-600 hover:text-brand-700">
                + Baru
              </Link>
            </div>
            {requests && requests.length > 0 ? (
              <ul className="space-y-3">
                {requests.map((r) => {
                  const items = (r.items as unknown as RequestItem[]) ?? [];
                  return (
                    <li key={r.code} className="card-float rounded-[22px] p-5">
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-mono text-sm font-semibold text-ink-900">{r.code}</span>
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_STYLES[r.status]}`}>
                          {REQUEST_STATUS_LABELS[r.status]}
                        </span>
                      </div>
                      <p className="mt-3 line-clamp-1 font-semibold text-ink-800">
                        {items.map((i) => i.name).join(", ") || "Barang"}
                      </p>
                      <p className="mt-1 text-xs text-silver-600">
                        {countryName(r.origin_country)} → {countryName(r.destination_country)} ·{" "}
                        {r.shipping_method === "handcarry" ? "Handcarry" : "Ekspedisi"} ·{" "}
                        {new Date(r.created_at).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}
                      </p>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="rounded-[22px] border-2 border-dashed border-silver-300 p-8 text-center">
                <p className="font-semibold text-ink-800">Belum ada permintaan.</p>
                <p className="mt-1 text-sm text-silver-600">Permintaan yang Anda kirim saat masuk akan muncul di sini.</p>
                <Link href="/titip-beli" className="btn-accent mt-5">
                  Mau Beli Apa?
                  <IconArrowRight className="h-4 w-4" />
                </Link>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
