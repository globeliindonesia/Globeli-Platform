import type { PortalStory } from "@/types/database";

// Shared by the server (home page query) and the client story components. Keep constants here, not in a
// "use client" file: a server component importing a value from a client module gets a reference, not the value.

export type Story = Pick<PortalStory, "id" | "author_id" | "media_path" | "media_kind" | "caption" | "background" | "created_at" | "expires_at">;
export const STORY_SELECT = "id, author_id, media_path, media_kind, caption, background, created_at, expires_at";

/** Text story backgrounds (portal_stories.background 0–7). */
export const STORY_BACKGROUNDS = [
  "bg-[linear-gradient(135deg,#ff9d01_0%,#ff7401_48%,#fe4b01_100%)] text-white",
  "bg-gradient-to-br from-ink-700 via-ink-800 to-ink-900 text-white",
  "bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600 text-white",
  "bg-gradient-to-br from-emerald-400 via-teal-500 to-cyan-700 text-white",
  "bg-gradient-to-br from-rose-400 via-pink-500 to-fuchsia-600 text-white",
  "bg-gradient-to-br from-amber-200 via-yellow-300 to-orange-400 text-ink-900",
  "bg-gradient-to-br from-white via-silver-100 to-silver-300 text-ink-900",
  "bg-gradient-to-br from-violet-500 via-purple-600 to-indigo-800 text-white",
];
