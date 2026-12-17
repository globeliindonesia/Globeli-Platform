"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FEED_PAGE, fetchPost, fetchPosts, type FeedPost } from "@/lib/portal/feed-shared";
import { channelTopic } from "@/lib/portal/shared";
import { ISparkle } from "../icons";
import { usePortal } from "../portal-context";
import { PostComposer } from "./composer";
import { PostCard } from "./post-card";

function byNewest(a: FeedPost, b: FeedPost) {
  return b.created_at.localeCompare(a.created_at);
}

/**
 * Post list with infinite scroll. Main feed: pinned posts first. Realtime: new posts from others show a
 * "postingan baru" pill, edits and deletions apply right away.
 */
export function Feed({
  initialPinned = [],
  initialPosts,
  authorId,
  showComposer = true,
  emptyText = "Belum ada postingan. Jadilah yang pertama berbagi kabar!",
}: {
  initialPinned?: FeedPost[];
  initialPosts: FeedPost[];
  authorId?: string;
  showComposer?: boolean;
  emptyText?: string;
}) {
  const { supabase, me } = usePortal();
  const [pinned, setPinned] = useState(initialPinned);
  const [posts, setPosts] = useState(initialPosts);
  const [hasMore, setHasMore] = useState(initialPosts.length >= FEED_PAGE);
  const [loading, setLoading] = useState(false);
  const [fresh, setFresh] = useState(0);
  const sentinel = useRef<HTMLDivElement>(null);
  // Ids on screen, for realtime updates (pin / edit by someone else).
  const known = useRef(new Set<string>());
  useEffect(() => {
    known.current = new Set([...pinned, ...posts].map((p) => p.id));
  }, [pinned, posts]);

  const place = useCallback(
    (p: FeedPost) => {
      setPinned((list) => {
        const rest = list.filter((x) => x.id !== p.id);
        return !authorId && p.pinned_at ? [p, ...rest] : rest;
      });
      setPosts((list) => {
        const rest = list.filter((x) => x.id !== p.id);
        return !authorId && p.pinned_at ? rest : [...rest, p].sort(byNewest);
      });
    },
    [authorId],
  );
  const drop = useCallback((id: string) => {
    setPinned((l) => l.filter((x) => x.id !== id));
    setPosts((l) => l.filter((x) => x.id !== id));
  }, []);

  const loadMore = useCallback(async () => {
    if (loading || !hasMore) return;
    setLoading(true);
    const last = posts[posts.length - 1];
    const { posts: older } = await fetchPosts(supabase, { authorId, before: last?.created_at });
    setPosts((l) => [...l, ...older.filter((p) => !l.some((x) => x.id === p.id))]);
    setHasMore(older.length >= FEED_PAGE);
    setLoading(false);
  }, [loading, hasMore, posts, supabase, authorId]);

  const refresh = async () => {
    const { pinned: p, posts: list } = await fetchPosts(supabase, { authorId });
    setPinned(p);
    setPosts(list);
    setHasMore(list.length >= FEED_PAGE);
    setFresh(0);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => entries[0]?.isIntersecting && void loadMore(), { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [loadMore]);

  useEffect(() => {
    const channel = supabase
      .channel(channelTopic(`feed-${authorId ?? "all"}`))
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "portal_posts", ...(authorId ? { filter: `author_id=eq.${authorId}` } : {}) },
        (payload) => {
          const row = payload.new as { author_id: string };
          if (row.author_id !== me.id) setFresh((n) => n + 1);
        },
      )
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "portal_posts" }, async (payload) => {
        const id = (payload.new as { id: string }).id;
        const p = await fetchPost(supabase, id);
        if (p && (known.current.has(id) || (!authorId && p.pinned_at))) place(p);
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "portal_posts" }, (payload) => {
        const id = (payload.old as { id?: string }).id;
        if (id) drop(id);
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, authorId, me.id, place, drop]);

  const all = [...pinned, ...posts];

  return (
    <div className="space-y-5">
      {showComposer && <PostComposer onPosted={(p) => place(p)} />}

      {fresh > 0 && (
        <div className="sticky top-20 z-20 flex justify-center">
          <button
            type="button"
            onClick={refresh}
            className="bg-brand-gradient inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold text-white shadow-[0_16px_40px_-12px_rgba(240,90,0,0.7)] transition hover:-translate-y-0.5"
          >
            <ISparkle className="h-4 w-4" />
            {fresh} postingan baru
          </button>
        </div>
      )}

      {all.length === 0 && (
        <div className="card-float flex flex-col items-center rounded-[24px] px-6 py-14 text-center">
          <span className="bg-brand-gradient flex h-14 w-14 items-center justify-center rounded-2xl text-2xl shadow-lg">✨</span>
          <p className="mt-4 max-w-sm text-sm text-silver-600">{emptyText}</p>
        </div>
      )}

      {all.map((p) => (
        <PostCard key={p.id} post={p} onChange={place} onRemove={drop} />
      ))}

      <div ref={sentinel} />
      {loading && (
        <div className="card-float space-y-3 rounded-[24px] p-5">
          <div className="flex gap-3">
            <span className="h-10 w-10 animate-pulse rounded-full bg-silver-200" />
            <span className="h-10 flex-1 animate-pulse rounded-xl bg-silver-100" />
          </div>
          <span className="block h-40 animate-pulse rounded-2xl bg-silver-100" />
        </div>
      )}
      {!hasMore && all.length > 3 && <p className="py-4 text-center text-xs text-silver-500">Sudah sampai postingan paling awal.</p>}
    </div>
  );
}
