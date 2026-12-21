import type { Metadata } from "next";
import { livekitEnabled } from "@/lib/portal/livekit";
import { createClient } from "@/lib/supabase/server";
import { GuestRoom } from "./guest-room";

export const metadata: Metadata = {
  title: "Public Meeting",
  robots: { index: false, follow: false },
};

const TOKEN = /^[A-Za-z0-9_-]{20,64}$/;

/** Guest entrance of a Public Meeting: people outside the company join through the link a host shared. */
export default async function GuestMeetingPage({ params }: PageProps<"/meet/[token]">) {
  const { token } = await params;
  let info: { title: string; starts_at: string; ends_at: string; status: string; host_name: string } | null = null;
  if (TOKEN.test(token)) {
    const supabase = await createClient();
    const { data } = await supabase.rpc("portal_meet_guest_info", { p_token: token });
    info = data?.[0] ?? null;
  }
  return <GuestRoom token={token} info={info} videoEnabled={livekitEnabled()} />;
}
