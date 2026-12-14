import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Eyebrow } from "@/components/site/ui";
import { getCustomerProfile, safeNextPath } from "@/lib/customer";
import { SITE } from "@/lib/site";
import { ProfileEditor } from "../profile-editor";

export const metadata: Metadata = { title: "Lengkapi akun", robots: { index: false, follow: false } };

/** First sign-in: name, birth details, email, phones, addresses. Then /akun/verifikasi. */
export default async function OnboardingPage({ searchParams }: PageProps<"/akun/lengkapi">) {
  const next = safeNextPath((await searchParams).next);
  const profile = await getCustomerProfile();
  if (!profile) redirect(`/masuk?next=${encodeURIComponent(`/akun/lengkapi?next=${next}`)}`);
  if (profile.customer.profile_completed_at) redirect(next);

  return (
    <div className="surface-silver">
      <div className="mx-auto max-w-3xl px-5 py-14 sm:px-8 sm:py-20">
        <div data-reveal>
          <Eyebrow align="left">Akun baru</Eyebrow>
          <h1 className="font-display mt-3 text-3xl font-bold text-ink-900 sm:text-4xl">
            Selamat datang di <span className="text-gradient-brand">{SITE.brand}</span>.
          </h1>
          <p className="mt-3 max-w-xl text-silver-600">
            Lengkapi data Anda sekali saja. Setelah itu form titip beli terisi otomatis dan Anda tinggal memilih alamat pengiriman.
          </p>
        </div>
        <section data-reveal className="card-float mt-10 rounded-[28px] p-6 sm:p-10">
          <ProfileEditor
            mode="onboarding"
            next={next}
            customer={profile.customer}
            phones={profile.phones}
            addresses={profile.addresses}
          />
        </section>
      </div>
    </div>
  );
}
