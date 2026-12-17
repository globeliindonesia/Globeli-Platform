"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  FEED_FILTERS,
  FEED_PAGE,
  fetchCommentCounts,
  fetchPost,
  fetchPosts,
  matchesFilter,
  type FeedFilter,
  type FeedPost,
  type Reaction,
} from "@/lib/portal/feed-shared";
import { channelTopic } from "@/lib/portal/shared";
import type { PortalPost } from "@/types/database";
import { IHash, ISparkle, IX } from "../icons";
import { usePortal } from "../portal-context";
import { PostComposer } from "./composer";
import { useFeedChannel } from "./feed-live";
import { PostCard, type Floater } from "./post-card";

function byNewest(a: FeedPost, b: FeedPost) {
  return b.created_at.localeCompare(a.created_at);
}

const EMPTY: Record<FeedFilter, string> = {
  all: "Belum ada postingan. Jadilah yang pertama berbagi kabar!",
  announcement: "Belum ada pengumuman.",
  poll: "Belum ada polling. Buat polling pertama untuk tim!",
  kudos: "Belum ada apresiasi. Beri apresiasi untuk rekan yang membantu Anda!",
  media: "Belum ada foto atau video.",
  saved: "Belum ada postingan yang Anda simpan. Tekan “Simpan” di postingan untuk membacanya lagi nanti.",
};

function Skeleton() {
  return (
    <div className="card-float space-y-3 rounded-[24px] p-5">
      <div className="flex gap-3">
        <span className="h-10 w-10 animate-pulse rounded-full bg-silver-200" />
        <span className="h-10 flex-1 animate-pulse rounded-xl bg-silver-100" />
      </div>
      <span className="block h-40 animate-pulse rounded-2xl bg-silver-100" />
    </div>
  );
}

/**
 * Post list with tabs and infinite scroll. Main feed: pinned posts first, optional #tag filter. Realtime: new posts
 * from others show a "postingan baru" pill; edits, deletions, reactions (floating emoji), comment counts, poll
 * votes and views apply right away.
 */
export function Feed({
  initialPinned = [],
  initialPosts,
  authorId,
  showComposer = true,
  showTabs = false,
  tag = null,
  emptyText,
}: {
  initialPinned?: FeedPost[];
  initialPosts: FeedPost[];
  authorId?: string;
  showComposer?: boolean;
  showTabs?: boolean;
  tag?: string | null;
  emptyText?: string;
}) {
  const { supabase, me } = usePortal();
  const [filter, setFilter] = useState<FeedFilter>("all");
  const [pinned, setPinned] = useState(initialPinned);
  const [posts, setPosts] = useState(initialPosts);
  const [hasMore, setHasMore] = useState(initialPosts.length >= FEED_PAGE);
  const [loading, setLoading] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [fresh, setFresh] = useState(0);
  const [floaters, setFloaters] = useState<Record<string, Floater[]>>({});
  const sentinel = useRef<HTMLDivElement>(null);
  useFeedChannel();

  const pinnedMode = !authorId && filter === "all" && !tag;
  // Ids on screen and the current tab, for realtime handlers bound once.
  const known = useRef(new Set<string>());
  const view = useRef({ filter, tag, pinnedMode });
  useEffect(() => {
    known.current = new Set([...pinned, ...posts].map((p) => p.id));
    view.current = { filter, tag, pinnedMode };
  }, [pinned, posts, filter, tag, pinnedMode]);

  const place = useCallback((p: FeedPost) => {
    const pm = view.current.pinnedMode;
    setPinned((list) => {
      const rest = list.filter((x) => x.id !== p.id);
      return pm && p.pinned_at ? [p, ...rest] : rest;
    });
    setPosts((list) => {
      const rest = list.filter((x) => x.id !== p.id);
      return pm && p.pinned_at ? rest : [...rest, p].sort(byNewest);
    });
  }, []);
  const patch = useCallback((id: string | undefined, fn: (p: FeedPost) => FeedPost) => {
    if (!id || !known.current.has(id)) return;
    setPinned((l) => (l.some((x) => x.id === id) ? l.map((x) => (x.id === id ? fn(x) : x)) : l));
    setPosts((l) => (l.some((x) => x.id === id) ? l.map((x) => (x.id === id ? fn(x) : x)) : l));
  }, []);
  const drop = useCallback((id: string) => {
    setPinned((l) => l.filter((x) => x.id !== id));
    setPosts((l) => l.filter((x) => x.id !== id));
  }, []);

  const loadMore = useCallback(async () => {
    if (loading || !hasMore || switching) return;
    setLoading(true);
    const last = posts[posts.length - 1];
    const { posts: older } = await fetchPosts(supabase, { authorId, before: last?.created_at, filter, tag });
    setPosts((l) => [...l, ...older.filter((p) => !l.some((x) => x.id === p.id))]);
    setHasMore(older.length >= FEED_PAGE);
    setLoading(false);
  }, [loading, hasMore, switching, posts, supabase, authorId, filter, tag]);

  const reload = useCallback(
    async (next: FeedFilter, scroll: boolean) => {
      setSwitching(true);
      const { pinned: p, posts: list } = await fetchPosts(supabase, { authorId, filter: next, tag });
      setPinned(p);
      setPosts(list);
      setHasMore(list.length >= FEED_PAGE);
      setFresh(0);
      setSwitching(false);
      if (scroll) window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [supabase, authorId, tag],
  );

  const chooseFilter = (next: FeedFilter) => {
    if (next === filter) return;
    setFilter(next);
    void reload(next, false);
  };

  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => entries[0]?.isIntersecting && void loadMore(), { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [loadMore]);

  useEffect(() => {
    let countTimer: ReturnType<typeof setTimeout> | null = null;
    const refreshCounts = () => {
      if (countTimer) clearTimeout(countTimer);
      countTimer = setTimeout(async () => {
        const counts = await fetchCommentCounts(supabase, [...known.current]);
        counts.forEach((n, id) => patch(id, (p) => (p.commentCount === n ? p : { ...p, commentCount: n })));
      }, 500);
    };
    const float = (postId: string, emoji: string) => {
      if (!known.current.has(postId)) return;
      const f = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, emoji };
      setFloaters((all) => ({ ...all, [postId]: [...(all[postId] ?? []).slice(-6), f] }));
    };

    const channel = supabase
      .channel(channelTopic(`feed-${authorId ?? "all"}`))
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "portal_posts", ...(authorId ? { filter: `author_id=eq.${authorId}` } : {}) },
        (payload) => {
          const row = payload.new as PortalPost;
          const { filter: f, tag: t } = view.current;
          if (row.author_id !== me.id && matchesFilter(row, f, t)) setFresh((n) => n + 1);
        },
      )
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "portal_posts" }, async (payload) => {
        const row = payload.new as PortalPost;
        if (!known.current.has(row.id) && !(view.current.pinnedMode && row.pinned_at)) return;
        const p = await fetchPost(supabase, row.id);
        if (p) place(p);
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "portal_posts" }, (payload) => {
        const id = (payload.old as { id?: string }).id;
        if (id) drop(id);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "portal_post_reactions" }, (payload) => {
        if (payload.eventType === "DELETE") {
          const old = payload.old as { post_id?: string; user_id?: string };
          patch(old.post_id, (p) => ({ ...p, reactions: p.reactions.filter((r) => r.user_id !== old.user_id) }));
          return;
        }
        const row = payload.new as Reaction & { post_id: string };
        patch(row.post_id, (p) => ({
          ...p,
          reactions: [...p.reactions.filter((r) => r.user_id !== row.user_id), { user_id: row.user_id, emoji: row.emoji }],
        }));
        if (row.user_id !== me.id) float(row.post_id, row.emoji);
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "portal_post_comments" }, (payload) => {
        const row = payload.new as { post_id: string };
        if (known.current.has(row.post_id)) refreshCounts();
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "portal_post_comments" }, refreshCounts)
      .on("postgres_changes", { event: "*", schema: "public", table: "portal_poll_votes" }, (payload) => {
        if (payload.eventType === "DELETE") {
          const old = payload.old as { post_id?: string; user_id?: string; choice?: number };
          patch(old.post_id, (p) => ({ ...p, votes: p.votes.filter((v) => !(v.user_id === old.user_id && v.choice === old.choice)) }));
          return;
        }
        const row = payload.new as { post_id: string; user_id: string; choice: number };
        patch(row.post_id, (p) =>
          p.votes.some((v) => v.user_id === row.user_id && v.choice === row.choice)
            ? p
            : { ...p, votes: [...p.votes, { user_id: row.user_id, choice: row.choice }] },
        );
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "portal_post_views" }, (payload) => {
        const row = payload.new as { post_id: string; user_id: string; seen_at: string };
        patch(row.post_id, (p) =>
          p.views.some((v) => v.user_id === row.user_id) ? p : { ...p, views: [...p.views, { user_id: row.user_id, seen_at: row.seen_at }] },
        );
      })
      .subscribe();
    return () => {
      if (countTimer) clearTimeout(countTimer);
      void supabase.removeChannel(channel);
    };
  }, [supabase, authorId, me.id, place, drop, patch]);

  const all = [...pinned, ...posts];
  const empty = emptyText ?? (tag ? `Belum ada postingan dengan #${tag}.` : EMPTY[filter]);

  return (
    <div className="space-y-5">
      {showComposer && filter !== "saved" && (
        <PostComposer
          onPosted={(p) => {
            if (matchesFilter(p, view.current.filter, view.current.tag)) place(p);
          }}
        />
      )}

      {tag && (
        <div className="card-float flex items-center gap-3 rounded-[22px] px-4 py-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-50 text-sky-700">
            <IHash className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-silver-500">Tagar</span>
            <span className="block truncate text-lg font-bold text-ink-900">#{tag}</span>
          </span>
          <Link href="/admin" className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold text-silver-600 hover:bg-silver-100">
            <IX className="h-4 w-4" />
            Semua postingan
          </Link>
        </div>
      )}

      {showTabs && !tag && (
        <div className="sticky top-[68px] z-20 -mx-1 overflow-x-auto px-1 py-1" role="tablist" aria-label="Filter feed">
          <div className="inline-flex gap-1 rounded-full bg-white/85 p-1 shadow-[0_10px_30px_-18px_rgba(22,22,23,0.45)] ring-1 ring-silver-200 backdrop-blur-xl">
            {FEED_FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={filter === f.key}
                onClick={() => chooseFilter(f.key)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold whitespace-nowrap transition ${
                  filter === f.key ? "bg-ink-900 text-white" : "text-silver-600 hover:bg-silver-100 hover:text-ink-900"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {fresh > 0 && (
        <div className="sticky top-32 z-20 flex justify-center">
          <button
            type="button"
            onClick={() => void reload(filter, true)}
            className="bg-brand-gradient pop-in inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold text-white shadow-[0_16px_40px_-12px_rgba(240,90,0,0.7)] transition hover:-translate-y-0.5"
          >
            <ISparkle className="h-4 w-4" />
            {fresh} postingan baru
          </button>
        </div>
      )}

      {switching ? (
        <Skeleton />
      ) : (
        <>
          {all.length === 0 && (
            <div className="card-float flex flex-col items-center rounded-[24px] px-6 py-14 text-center">
              <span className="bg-brand-gradient flex h-14 w-14 items-center justify-center rounded-2xl text-2xl shadow-lg">✨</span>
              <p className="mt-4 max-w-sm text-sm text-silver-600">{empty}</p>
            </div>
          )}

          {all.map((p) => (
            <div key={p.id} className="pop-in">
              <PostCard
                post={p}
                onChange={place}
                onRemove={drop}
                floaters={floaters[p.id]}
                onFloaterDone={(id) =>
                  setFloaters((f) => {
                    const rest = (f[p.id] ?? []).filter((x) => x.id !== id);
                    const next = { ...f };
                    if (rest.length) next[p.id] = rest;
                    else delete next[p.id];
                    return next;
                  })
                }
              />
            </div>
          ))}
        </>
      )}

      <div ref={sentinel} />
      {loading && <Skeleton />}
      {!hasMore && !switching && all.length > 3 && <p className="py-4 text-center text-xs text-silver-500">Sudah sampai postingan paling awal.</p>}
    </div>
  );
}
