import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { SiteSettings } from "@/types/database";

export const SOCIAL_KEYS = ["tiktok_url", "instagram_url", "facebook_url", "threads_url", "youtube_url"] as const;
export type SocialKey = (typeof SOCIAL_KEYS)[number];

export const SOCIAL_META: Record<SocialKey, { label: string; hosts: string[]; placeholder: string }> = {
  instagram_url: { label: "Instagram", hosts: ["instagram.com"], placeholder: "https://instagram.com/borderlink" },
  tiktok_url: { label: "TikTok", hosts: ["tiktok.com"], placeholder: "https://tiktok.com/@borderlink" },
  facebook_url: { label: "Facebook", hosts: ["facebook.com", "fb.com"], placeholder: "https://facebook.com/borderlink" },
  threads_url: { label: "Threads", hosts: ["threads.net", "threads.com"], placeholder: "https://threads.net/@borderlink" },
  youtube_url: { label: "YouTube", hosts: ["youtube.com", "youtu.be"], placeholder: "https://youtube.com/@borderlink" },
};

const EMPTY: SiteSettings = {
  id: 1,
  contact_email: null,
  whatsapp: null,
  instagram_url: null,
  tiktok_url: null,
  facebook_url: null,
  threads_url: null,
  youtube_url: null,
  created_at: "",
  updated_at: "",
};

/** Contact details and social links, edited in CMS > Pengaturan. Falls back to empty if the query fails. */
export const getSiteSettings = cache(async (): Promise<SiteSettings> => {
  const supabase = await createClient();
  try {
    const { data, error } = await supabase.from("site_settings").select("*").eq("id", 1).maybeSingle();
    if (error) console.error("Failed to load site settings", error.message);
    return data ?? EMPTY;
  } catch (e) {
    console.error("Failed to load site settings", e);
    return EMPTY;
  }
});

export type ContactLink = { key: SocialKey | "email" | "whatsapp"; label: string; href: string };

/** Only the links that are filled in, in a fixed order. */
export function contactLinks(s: SiteSettings): ContactLink[] {
  const links: ContactLink[] = [];
  if (s.whatsapp) links.push({ key: "whatsapp", label: "WhatsApp", href: `https://wa.me/${s.whatsapp}` });
  if (s.contact_email) links.push({ key: "email", label: "Email", href: `mailto:${s.contact_email}` });
  for (const key of SOCIAL_KEYS) {
    const href = s[key];
    if (href) links.push({ key, label: SOCIAL_META[key].label, href });
  }
  return links;
}
