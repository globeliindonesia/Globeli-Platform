import type { ContactLink } from "@/lib/settings";
import { IconFacebook, IconInstagram, IconMail, IconThreads, IconTiktok, IconWhatsapp, IconYoutube } from "./icons";

const ICONS = {
  whatsapp: IconWhatsapp,
  email: IconMail,
  instagram_url: IconInstagram,
  tiktok_url: IconTiktok,
  facebook_url: IconFacebook,
  threads_url: IconThreads,
  youtube_url: IconYoutube,
} as const;

/** Round icon links for contact and social media (set in CMS > Pengaturan). */
export function SocialLinks({
  links,
  tone = "dark",
  className = "",
}: {
  links: ContactLink[];
  tone?: "dark" | "light";
  className?: string;
}) {
  const base =
    tone === "dark"
      ? "border-white/15 bg-white/[0.06] text-white/80 hover:border-transparent hover:text-white"
      : "border-silver-300 bg-white text-ink-800 hover:border-transparent hover:text-white";
  return (
    <ul className={`flex flex-wrap gap-2.5 ${className}`}>
      {links.map(({ key, label, href }) => {
        const Icon = ICONS[key];
        if (!href) {
          // Not filled in the CMS yet: show the icon, not clickable.
          return (
            <li key={key}>
              <span
                aria-label={`${label} (segera)`}
                title={`${label} (segera)`}
                className={`flex h-11 w-11 items-center justify-center rounded-full border opacity-40 ${base}`}
              >
                <Icon className="h-[18px] w-[18px]" />
              </span>
            </li>
          );
        }
        const external = !href.startsWith("mailto:");
        return (
          <li key={key}>
            <a
              href={href}
              aria-label={label}
              title={label}
              {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              className={`group relative flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border transition duration-500 ease-premium hover:-translate-y-1 hover:shadow-[0_14px_30px_-12px_rgba(240,90,0,0.8)] ${base}`}
            >
              <span
                aria-hidden
                className="bg-brand-gradient absolute inset-0 scale-50 rounded-full opacity-0 transition duration-500 ease-premium group-hover:scale-100 group-hover:opacity-100"
              />
              <Icon className="relative h-[18px] w-[18px]" />
            </a>
          </li>
        );
      })}
    </ul>
  );
}
