import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { IconArrowRight } from "@/components/site/icons";
import { Eyebrow } from "@/components/site/ui";
import { getCustomerProfile, safeNextPath } from "@/lib/customer";
import { formatPhone } from "@/lib/intl-formats";
import { verificationConfig } from "@/lib/verification";
import { VerifyCard } from "./verify-card";

export const metadata: Metadata = { title: "Verifikasi akun", robots: { index: false, follow: false } };

export default async function VerifyPage({ searchParams }: PageProps<"/akun/verifikasi">) {
  const sp = await searchParams;
  const next = safeNextPath(sp.next);
  const auto = sp.auto === "1";

  const profile = await getCustomerProfile();
  if (!profile) redirect("/masuk?next=/akun/verifikasi");
  const { customer, phones } = profile;
  if (!customer.profile_completed_at) redirect(`/akun/lengkapi?next=${encodeURIComponent(next)}`);

  const config = verificationConfig();
  const allVerified = Boolean(customer.email_verified_at) && phones.every((p) => p.verified_at);

  return (
    <div className="surface-silver">
      <div className="mx-auto max-w-3xl px-5 py-14 sm:px-8 sm:py-20">
        <ol className="mb-10 flex items-center gap-2 text-sm font-semibold sm:gap-3" aria-label="Langkah">
          {["Data diri", "Alamat", "Verifikasi"].map((label, i) => (
            <li key={label} className="flex items-center gap-2 sm:gap-3">
              <span className="bg-brand-gradient flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white">
                {i + 1}
              </span>
              <span className={i === 2 ? "text-ink-900" : "text-silver-500"}>{label}</span>
              {i < 2 && <span className="h-px w-5 bg-silver-300 sm:w-10" />}
            </li>
          ))}
        </ol>

        <div data-reveal>
          <Eyebrow align="left">Verifikasi</Eyebrow>
          <h1 className="font-display mt-3 text-3xl font-bold text-ink-900 sm:text-4xl">
            Satu langkah lagi, <span className="text-gradient-brand">{customer.full_name?.split(" ")[0] || "Kak"}</span>.
          </h1>
          <p className="mt-3 max-w-xl text-silver-600">
            Kami kirim kode 6 angka untuk memastikan email dan nomor HP Anda aktif. Ini melindungi akun dan pesanan Anda.
          </p>
        </div>

        <div className="mt-10 space-y-4">
          <div data-reveal>
            <VerifyCard
              kind="email"
              title="Email"
              target={customer.email ?? "-"}
              verified={Boolean(customer.email_verified_at)}
              available={config.email}
              autoSend={auto}
            />
          </div>
          {phones.map((p, i) => (
            <div key={p.id} data-reveal style={{ "--reveal-delay": `${(i + 1) * 100}ms` } as React.CSSProperties}>
              <VerifyCard
                kind="phone"
                phoneId={p.id}
                title={p.is_primary ? "Nomor HP utama" : "Nomor HP cadangan"}
                target={formatPhone(p.phone)}
                verified={Boolean(p.verified_at)}
                available={config.phone}
                autoSend={auto && p.is_primary}
              />
            </div>
          ))}
        </div>

        <div className="mt-10 flex flex-wrap items-center gap-4">
          <Link href={next} className={allVerified ? "btn-accent px-7 py-3" : "btn-primary px-7 py-3"}>
            {allVerified ? "Selesai" : "Lanjut"}
            <IconArrowRight className="h-4 w-4" />
          </Link>
          {!allVerified && (
            <span className="text-sm text-silver-600">Belum sempat? Verifikasi kapan saja dari halaman akun.</span>
          )}
        </div>
      </div>
    </div>
  );
}
