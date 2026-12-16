import type { Metadata } from "next";
import { Paragraphs, fill } from "@/components/site/rich-text";
import { Eyebrow } from "@/components/site/ui";
import { getContent, getContentTokens } from "@/lib/content";

export const metadata: Metadata = { title: "Syarat & Ketentuan" };

export default async function TermsPage() {
  // Copy is edited in CMS → Konten → Syarat & Ketentuan (defaults in src/lib/content/schema.ts).
  const [c, tokens] = await Promise.all([getContent("legal.terms"), getContentTokens()]);
  return (
    <div className="bg-white">
      <div className="mx-auto max-w-3xl px-5 py-16 sm:px-8 sm:py-24">
        <Eyebrow align="left">{c.eyebrow}</Eyebrow>
        <h1 className="mt-5 text-4xl font-bold tracking-tight text-ink-900 sm:text-5xl">{fill(c.title, tokens)}</h1>
        {c.subtitle && <p className="mt-4 text-silver-600">{fill(c.subtitle, tokens)}</p>}
        <div className="mt-12 space-y-10">
          {c.sections.map((s, i) => (
            <section key={i}>
              <h2 className="text-xl font-bold text-ink-900">{fill(s.title, tokens)}</h2>
              <div className="mt-3 space-y-3 leading-relaxed text-silver-600">
                <Paragraphs text={s.body} tokens={tokens} />
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
