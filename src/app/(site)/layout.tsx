import type { Metadata } from "next";
import { SiteFooter } from "@/components/site/footer";
import { SiteHeader } from "@/components/site/header";
import { fill } from "@/components/site/rich-text";
import { SupportWidget } from "@/components/site/support-widget";
import { getContent, getContentTokens } from "@/lib/content";
import { SITE } from "@/lib/site";

/** Site description from CMS → Konten → SEO. openGraph is replaced as a whole when overridden, so repeat it. */
export async function generateMetadata(): Promise<Metadata> {
  const [seo, tokens] = await Promise.all([getContent("site.seo"), getContentTokens()]);
  const description = fill(seo.description, tokens).replace(/\*\*/g, "");
  return {
    description,
    openGraph: {
      title: `${SITE.brand} · ${SITE.tagline}`,
      description,
      siteName: SITE.brand,
      locale: "id_ID",
      type: "website",
      images: [{ url: "/brand/logo-full.png", width: 1200, height: 218 }],
    },
  };
}

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
      <SupportWidget />
    </div>
  );
}
