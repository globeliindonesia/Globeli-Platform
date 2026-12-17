import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SinglePost } from "@/components/portal/feed/single-post";
import { IArrowLeft } from "@/components/portal/icons";
import { requireStaff } from "@/lib/auth";
import { fetchPost } from "@/lib/portal/feed-shared";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Postingan" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PostPage({ params }: PageProps<"/admin/posts/[id]">) {
  await requireStaff();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const post = await fetchPost(await createClient(), id);
  if (!post) notFound();
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href="/admin" className="inline-flex items-center gap-1.5 text-sm font-semibold text-silver-600 hover:text-ink-900">
        <IArrowLeft className="h-4 w-4" />
        Beranda
      </Link>
      <SinglePost initial={post} />
    </div>
  );
}
