/**
 * Feed queries shared by the server (first page) and the browser (next pages, refresh). Client-safe.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, PortalComment, PortalPost } from "@/types/database";

export type Reaction = { user_id: string; emoji: string };
export type FeedPost = PortalPost & { reactions: Reaction[]; commentCount: number };
export type FeedComment = PortalComment & { reactions: Reaction[] };

export const POST_SELECT =
  "id, author_id, body, attachments, mentions, tagged, pinned_at, edited_at, created_at, updated_at, reactions:portal_post_reactions(user_id, emoji), comments:portal_post_comments(count)";
export const COMMENT_SELECT = "*, reactions:portal_comment_reactions(user_id, emoji)";
export const FEED_PAGE = 10;

type Client = SupabaseClient<Database>;
type Row = PortalPost & { reactions: Reaction[] | null; comments: { count: number }[] | null };

export function normalizePost(row: Row): FeedPost {
  const { comments, reactions, ...post } = row;
  return { ...post, reactions: reactions ?? [], commentCount: comments?.[0]?.count ?? 0 };
}

/** Pinned posts (main feed only) + the newest posts, or the posts older than `before`. */
export async function fetchPosts(
  supabase: Client,
  { authorId, before, limit = FEED_PAGE }: { authorId?: string; before?: string; limit?: number } = {},
): Promise<{ pinned: FeedPost[]; posts: FeedPost[]; error: boolean }> {
  let q = supabase.from("portal_posts").select(POST_SELECT).order("created_at", { ascending: false }).limit(limit);
  if (authorId) q = q.eq("author_id", authorId);
  else q = q.is("pinned_at", null);
  if (before) q = q.lt("created_at", before);
  const pinnedQuery =
    !authorId && !before
      ? supabase.from("portal_posts").select(POST_SELECT).not("pinned_at", "is", null).order("pinned_at", { ascending: false }).limit(5)
      : null;
  const [main, pinned] = await Promise.all([q, pinnedQuery]);
  return {
    pinned: ((pinned?.data ?? []) as unknown as Row[]).map(normalizePost),
    posts: ((main.data ?? []) as unknown as Row[]).map(normalizePost),
    error: Boolean(main.error),
  };
}

export async function fetchPost(supabase: Client, id: string): Promise<FeedPost | null> {
  const { data } = await supabase.from("portal_posts").select(POST_SELECT).eq("id", id).maybeSingle();
  return data ? normalizePost(data as unknown as Row) : null;
}
