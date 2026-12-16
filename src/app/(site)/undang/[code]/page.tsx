import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { IconArrowRight, IconCheck } from "@/components/site/icons";
import { Rich, fill } from "@/components/site/rich-text";
import { Eyebrow } from "@/components/site/ui";
import { getContent, getContentTokens } from "@/lib/content";
import { getLoyaltySettings } from "@/lib/loyalty";
import { REFERRAL_CODE_PATTERN } from "@/lib/loyalty-labels";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Undangan dari teman",
  description: `Daftar ${SITE.brand} dengan kode teman Anda dan kumpulkan poin belanja.`,
  robots: { index: false, follow: false },
};

/** Landing page of a referral link: explains the points, then sign-up keeps the code (see /masuk ?ref=). Copy: CMS → Konten. */
export default async function InvitePage({ params }: PageProps<"/undang/[code]">) {
  const code = (await params).code.toUpperCase();
  if (!REFERRAL_CODE_PATTERN.test(code)) notFound();
  const [s, c, tokens] = await Promise.all([getLoyaltySettings(), getContent("referral.invite"), getContentTokens()]);

  return (
    <div className="surface-silver relative overflow-hidden">
      <div aria-hidden className="dot-grid absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
      <div className="relative mx-auto max-w-3xl px-5 py-16 text-center sm:px-8 sm:py-24">
        <div data-reveal>
          <Eyebrow>{fill(c.eyebrow, tokens)}</Eyebrow>
        </div>
        <h1 data-reveal className="mt-6 text-4xl font-bold leading-tight tracking-tight text-ink-900 sm:text-5xl">
          {fill(c.title, tokens)} {c.titleAccent && <span className="text-gradient-brand">{fill(c.titleAccent, tokens)}</span>}
        </h1>
        <p data-reveal className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-silver-600">
          <Rich text={c.intro} tokens={tokens} />
        </p>

        {s.referral_enabled ? (
          <div data-reveal className="card-float mx-auto mt-10 max-w-xl rounded-[28px] p-7 text-left sm:p-9">
            <p className="text-sm font-semibold text-silver-500">
              Kode undangan <span className="font-mono text-base font-bold text-ink-900">{code}</span>
            </p>
            <ul className="mt-5 space-y-4">
              {c.benefits.map((b, i) => (
                <li key={i} className="flex gap-3">
                  <span className="bg-brand-gradient mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white">
                    <IconCheck className="h-3.5 w-3.5" strokeWidth={2.6} />
                  </span>
                  <span>
                    <span className="block font-semibold text-ink-900">{fill(b.title, tokens)}</span>
                    <span className="text-sm text-silver-600">
                      <Rich text={b.text} tokens={tokens} />
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            <Link href={`/masuk?tab=daftar&next=/akun/poin&ref=${code}`} className="btn-accent mt-8 w-full justify-center py-3.5">
              {fill(c.cta, tokens)}
              <IconArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <Link href="/masuk" className="btn-accent mt-10">
            {fill(c.ctaPlain, tokens)}
            <IconArrowRight className="h-4 w-4" />
          </Link>
        )}
      </div>
    </div>
  );
}
