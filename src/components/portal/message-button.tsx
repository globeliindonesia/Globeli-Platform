"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { IChat } from "./icons";
import { usePortal } from "./portal-context";

/** Opens (or creates) the direct chat with this person. */
export function MessageButton({
  userId,
  label = "Kirim pesan",
  className = "btn-primary",
  compact = false,
}: {
  userId: string;
  label?: string;
  className?: string;
  compact?: boolean;
}) {
  const { supabase, me } = usePortal();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (userId === me.id) return null;

  return (
    <button
      type="button"
      disabled={busy}
      title={failed ? "Gagal membuka chat. Coba lagi." : label}
      aria-label={label}
      onClick={async () => {
        setBusy(true);
        setFailed(false);
        const { data, error } = await supabase.rpc("portal_open_direct", { p_other: userId });
        if (error || !data) {
          setBusy(false);
          setFailed(true);
          return;
        }
        router.push(`/admin/chat/${data}`);
      }}
      className={className}
    >
      <IChat className="h-4 w-4" />
      {!compact && (busy ? "Membuka…" : failed ? "Coba lagi" : label)}
    </button>
  );
}
