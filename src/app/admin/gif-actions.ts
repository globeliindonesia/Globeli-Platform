"use server";

import { requireStaff } from "@/lib/auth";

export type GifResult = { id: string; url: string; preview: string; w: number; h: number; title: string };

type GiphyItem = { id: string; title?: string; images?: { fixed_width?: { width?: string; height?: string } } };

/**
 * GIF search for comments and chat (GIPHY, needs the server-only env var GIPHY_API_KEY). Without a key the picker
 * only offers uploading a GIF file. URLs are rebuilt from the GIF id so they match the database check.
 */
export async function searchGifs(query: string): Promise<{ enabled: boolean; items: GifResult[]; error?: string }> {
  await requireStaff();
  const key = process.env.GIPHY_API_KEY;
  if (!key) return { enabled: false, items: [] };
  const q = query.trim().slice(0, 60);
  const params = new URLSearchParams({ api_key: key, limit: "24", rating: "pg-13", lang: "id" });
  if (q) params.set("q", q);
  try {
    const res = await fetch(`https://api.giphy.com/v1/gifs/${q ? "search" : "trending"}?${params}`, {
      next: { revalidate: q ? 300 : 1800 },
    });
    if (!res.ok) return { enabled: true, items: [], error: "GIF tidak bisa dimuat." };
    const json = (await res.json()) as { data?: GiphyItem[] };
    const items = (json.data ?? [])
      .filter((g) => /^[A-Za-z0-9]+$/.test(g.id))
      .map((g) => ({
        id: g.id,
        url: `https://media.giphy.com/media/${g.id}/giphy.gif`,
        preview: `https://media.giphy.com/media/${g.id}/200w.gif`,
        w: Number(g.images?.fixed_width?.width ?? 200),
        h: Number(g.images?.fixed_width?.height ?? 200),
        title: (g.title ?? "GIF").slice(0, 100),
      }));
    return { enabled: true, items };
  } catch {
    return { enabled: true, items: [], error: "GIF tidak bisa dimuat." };
  }
}
