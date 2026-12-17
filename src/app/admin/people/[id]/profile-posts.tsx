import { Feed } from "@/components/portal/feed/feed";
import { fetchPosts } from "@/lib/portal/feed-shared";
import { createClient } from "@/lib/supabase/server";

/** Posts by one member on their profile (the member writes new ones from here too). */
export async function ProfilePosts({ authorId, name, isSelf }: { authorId: string; name: string; isSelf: boolean }) {
  const supabase = await createClient();
  const { posts } = await fetchPosts(supabase, { authorId });
  return (
    <div className="min-w-0 space-y-4">
      <h2 className="px-1 text-xs font-semibold uppercase tracking-[0.2em] text-silver-500">Postingan</h2>
      <Feed
        initialPosts={posts}
        authorId={authorId}
        showComposer={isSelf}
        emptyText={isSelf ? "Anda belum memposting apa pun." : `${name.split(" ")[0]} belum memposting apa pun.`}
      />
    </div>
  );
}
