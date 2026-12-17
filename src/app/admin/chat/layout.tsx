import { requireStaff } from "@/lib/auth";
import { ChatShell } from "./chat-shell";

// The shell (chat list + open chat) lives in the layout so the list stays mounted while switching chats.
export default async function ChatLayout({ children }: LayoutProps<"/admin/chat">) {
  await requireStaff();
  return (
    <>
      <ChatShell />
      {children}
    </>
  );
}
