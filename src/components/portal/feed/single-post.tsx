"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { fetchPost, type FeedPost, type Reaction } from "@/lib/portal/feed-shared";
import { channelTopic } from "@/lib/portal/shared";
import { usePortal } from "../portal-context";
import { PostCard, type Floater } from "./post-card";

/** A post on its own page (links from notifications), comments open, live like the feed. */
export function SinglePost({ initial }: { initial: FeedPost }) {
  const router = useRouter();
  const { supabase, me } = usePortal();
  const [post, setPost] = useState(initial);
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const id = initial.id;

  useEffect(() => {
    const mine = (row: { post_id?: string }) => row.post_id === id;
    const channel = supabase
      .channel(channelTopic(`post-${id}`))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "portal_posts", filter: `id=eq.${id}` }, async () => {
        const p = await fetchPost(supabase, id);
        if (p) setPost(p);
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "portal_posts" }, (payload) => {
        if ((payload.old as { id?: string }).id === id) router.push("/admin");
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "portal_post_reactions" }, (payload) => {
        if (payload.eventType === "DELETE") {
          const old = payload.old as { post_id?: string; user_id?: string };
          if (mine(old)) setPost((p) => ({ ...p, reactions: p.reactions.filter((r) => r.user_id !== old.user_id) }));
          return;
        }
        const row = payload.new as Reaction & { post_id: string };
        if (!mine(row)) return;
        setPost((p) => ({ ...p, reactions: [...p.reactions.filter((r) => r.user_id !== row.user_id), { user_id: row.user_id, emoji: row.emoji }] }));
        if (row.user_id !== me.id) setFloaters((f) => [...f.slice(-6), { id: `${Date.now()}-${Math.random()}`, emoji: row.emoji }]);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "portal_poll_votes" }, (payload) => {
        if (payload.eventType === "DELETE") {
          const old = payload.old as { post_id?: string; user_id?: string; choice?: number };
          if (mine(old)) setPost((p) => ({ ...p, votes: p.votes.filter((v) => !(v.user_id === old.user_id && v.choice === old.choice)) }));
          return;
        }
        const row = payload.new as { post_id: string; user_id: string; choice: number };
        if (!mine(row)) return;
        setPost((p) =>
          p.votes.some((v) => v.user_id === row.user_id && v.choice === row.choice)
            ? p
            : { ...p, votes: [...p.votes, { user_id: row.user_id, choice: row.choice }] },
        );
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "portal_post_views", filter: `post_id=eq.${id}` }, (payload) => {
        const row = payload.new as { user_id: string; seen_at: string };
        setPost((p) => (p.views.some((v) => v.user_id === row.user_id) ? p : { ...p, views: [...p.views, row] }));
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, id, me.id, router]);

  return (
    <PostCard
      post={post}
      onChange={setPost}
      onRemove={() => router.push("/admin")}
      commentsOpen
      floaters={floaters}
      onFloaterDone={(fid) => setFloaters((f) => f.filter((x) => x.id !== fid))}
    />
  );
}
