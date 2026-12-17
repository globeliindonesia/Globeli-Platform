import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";

export const metadata: Metadata = { title: "Chat" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The open chat is rendered by the layout's ChatShell from the URL segment; access is enforced by RLS.
export default async function ChatThreadPage({ params }: PageProps<"/admin/chat/[id]">) {
  await requireStaff();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  return null;
}
