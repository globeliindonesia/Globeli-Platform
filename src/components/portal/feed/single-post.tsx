"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FeedPost } from "@/lib/portal/feed-shared";
import { PostCard } from "./post-card";

/** A post on its own page (links from notifications), comments open. */
export function SinglePost({ initial }: { initial: FeedPost }) {
  const router = useRouter();
  const [post, setPost] = useState(initial);
  return <PostCard post={post} onChange={setPost} onRemove={() => router.push("/admin")} commentsOpen />;
}
