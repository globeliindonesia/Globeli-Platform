import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";

export const metadata: Metadata = { title: "Chat" };

// Rendered by the layout's ChatShell (no chat open).
export default async function ChatPage() {
  await requireStaff();
  return null;
}
