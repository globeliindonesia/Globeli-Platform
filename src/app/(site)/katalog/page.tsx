import type { Metadata } from "next";
import Link from "next/link";
import { IconArrowRight, IconBag } from "@/components/site/icons";
import { Rich, fill } from "@/components/site/rich-text";
import { Eyebrow } from "@/components/site/ui";
import { getContent, getContentTokens } from "@/lib/content";
import { SITE, formatList } from "@/lib/site";

export const metadata: Metadata = {
  title: "Katalog",
  description: `Barang pilihan dari ${formatList(SITE.routes)} dengan harga all-in termasuk ongkir ke Indonesia.`,
};

export default async function CatalogPage() {
  const [c, tokens] = await Promise.all([getContent("katalog.soon"), getContentTokens()]);
  return (
    <div className="surface-silver relative overflow-hidden">
      <div aria-hidden className="dot-grid absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
      <div className="relative mx-auto flex max-w-3xl flex-col items-center px-5 py-24 text-center sm:py-32">
        <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-ink-900 text-white">
          <IconBag className="h-7 w-7" />
        </span>
        <div className="mt-8">
          <Eyebrow>{c.eyebrow}</Eyebrow>
        </div>
        <h1 className="mt-6 text-4xl font-bold tracking-tight text-ink-900 sm:text-6xl">
          {fill(c.title, tokens)}
          {c.titleAccent && (
            <>
              {" "}
              <span className="text-gradient-brand">{fill(c.titleAccent, tokens)}</span>
            </>
          )}
        </h1>
        <p className="mt-6 max-w-xl text-lg leading-relaxed text-silver-600">
          <Rich text={c.text} tokens={tokens} />
        </p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Link href="/minta-beliin" className="btn-accent px-7 py-3.5 text-base">
            {c.ctaPrimary}
            <IconArrowRight className="h-5 w-5" />
          </Link>
          <Link href="/" className="btn-secondary px-6 py-3.5 text-base">
            {c.ctaSecondary}
          </Link>
        </div>
      </div>
    </div>
  );
}
