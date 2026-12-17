/**
 * Feed queries shared by the server (first page) and the browser (next pages, refresh). Client-safe.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, PortalComment, PortalPost } from "@/types/database";

export type Reaction = { user_id: string; emoji: string };
export type PollVote = { user_id: string; choice: number };
export type PostView = { user_id: string; seen_at: string };
export type FeedPost = PortalPost & {
  reactions: Reaction[];
  commentCount: number;
  votes: PollVote[];
  views: PostView[];
  /** Saved by the signed-in member (saves are private, RLS returns only one's own). */
  saved: boolean;
};
export type FeedComment = PortalComment & { reactions: Reaction[] };

const POST_COLUMNS =
  "id, author_id, kind, body, attachments, extra, background, mentions, tagged, pinned_at, edited_at, created_at, updated_at, reactions:portal_post_reactions(user_id, emoji), comments:portal_post_comments(count), votes:portal_poll_votes(user_id, choice), views:portal_post_views(user_id, seen_at)";
export const POST_SELECT = `${POST_COLUMNS}, saves:portal_post_saves(user_id)`;
const SAVED_SELECT = `${POST_COLUMNS}, saves:portal_post_saves!inner(user_id)`;
export const COMMENT_SELECT = "*, reactions:portal_comment_reactions(user_id, emoji)";
export const FEED_PAGE = 10;

/** Feed tabs: everything, one post kind, posts with photos / videos, or the member's saved posts. */
export type FeedFilter = "all" | "announcement" | "poll" | "kudos" | "media" | "saved";

export const FEED_FILTERS: { key: FeedFilter; label: string }[] = [
  { key: "all", label: "Semua" },
  { key: "announcement", label: "Pengumuman" },
  { key: "poll", label: "Polling" },
  { key: "kudos", label: "Apresiasi" },
  { key: "media", label: "Foto & video" },
  { key: "saved", label: "Disimpan" },
];

export function isFeedFilter(value: unknown): value is FeedFilter {
  return typeof value === "string" && FEED_FILTERS.some((f) => f.key === value);
}

type Client = SupabaseClient<Database>;
type Row = PortalPost & {
  reactions: Reaction[] | null;
  comments: { count: number }[] | null;
  votes: PollVote[] | null;
  views: PostView[] | null;
  saves: { user_id: string }[] | null;
};

export function normalizePost(row: Row): FeedPost {
  const { comments, reactions, votes, views, saves, ...post } = row;
  return {
    ...post,
    reactions: reactions ?? [],
    commentCount: comments?.[0]?.count ?? 0,
    votes: votes ?? [],
    views: views ?? [],
    saved: (saves ?? []).length > 0,
  };
}

/** Does a post belong in a tab (used for realtime inserts)? */
export function matchesFilter(post: Pick<PortalPost, "kind" | "attachments" | "body">, filter: FeedFilter, tag?: string | null): boolean {
  if (tag && !new RegExp(`(^|[^\\p{L}\\p{N}_])#${escapeRegExp(tag)}(?![\\p{L}\\p{N}_])`, "iu").test(post.body ?? "")) return false;
  if (filter === "all" || filter === "saved") return filter === "all";
  if (filter === "media") return Array.isArray(post.attachments) && post.attachments.length > 0;
  return post.kind === filter;
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Pinned posts (main feed, "Semua" tab only) + the newest posts, or the posts older than `before`. */
export async function fetchPosts(
  supabase: Client,
  {
    authorId,
    before,
    limit = FEED_PAGE,
    filter = "all",
    tag = null,
  }: { authorId?: string; before?: string; limit?: number; filter?: FeedFilter; tag?: string | null } = {},
): Promise<{ pinned: FeedPost[]; posts: FeedPost[]; error: boolean }> {
  let q = supabase
    .from("portal_posts")
    .select(filter === "saved" ? SAVED_SELECT : POST_SELECT)
    .order("created_at", { ascending: false })
    .limit(limit);
  const withPinned = !authorId && !before && filter === "all" && !tag;
  if (authorId) q = q.eq("author_id", authorId);
  else if (filter === "all" && !tag) q = q.is("pinned_at", null);
  if (filter === "announcement" || filter === "poll" || filter === "kudos") q = q.eq("kind", filter);
  if (filter === "media") q = q.neq("attachments", "[]");
  if (tag) q = q.ilike("body", `%#${tag.replace(/[%_\\]/g, "")}%`);
  if (before) q = q.lt("created_at", before);
  const pinnedQuery = withPinned
    ? supabase.from("portal_posts").select(POST_SELECT).not("pinned_at", "is", null).order("pinned_at", { ascending: false }).limit(5)
    : null;
  const [main, pinned] = await Promise.all([q, pinnedQuery]);
  const posts = ((main.data ?? []) as unknown as Row[]).map(normalizePost);
  return {
    pinned: ((pinned?.data ?? []) as unknown as Row[]).map(normalizePost),
    // ilike also matches longer tags (#promo in #promosi): keep exact hashtags only.
    posts: tag ? posts.filter((p) => matchesFilter(p, "all", tag)) : posts,
    error: Boolean(main.error),
  };
}

export async function fetchPost(supabase: Client, id: string): Promise<FeedPost | null> {
  const { data } = await supabase.from("portal_posts").select(POST_SELECT).eq("id", id).maybeSingle();
  return data ? normalizePost(data as unknown as Row) : null;
}

/** Comment counts for posts on screen (after a comment is deleted somewhere). */
export async function fetchCommentCounts(supabase: Client, ids: string[]): Promise<Map<string, number>> {
  if (!ids.length) return new Map();
  const { data } = await supabase.from("portal_posts").select("id, comments:portal_post_comments(count)").in("id", ids);
  return new Map(
    ((data ?? []) as unknown as { id: string; comments: { count: number }[] | null }[]).map((r) => [r.id, r.comments?.[0]?.count ?? 0]),
  );
}

/** Trending hashtags in recent posts (server: Beranda side card). */
export function topHashtags(bodies: string[], limit = 6): { tag: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const body of bodies) {
    const seen = new Set<string>();
    for (const m of body.matchAll(/(^|[^\p{L}\p{N}_&/])#([\p{L}\p{N}_]{2,40})/gu)) {
      const tag = m[2].toLowerCase();
      if (!/\p{L}/u.test(tag) || seen.has(tag)) continue;
      seen.add(tag);
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
    .slice(0, limit);
}
