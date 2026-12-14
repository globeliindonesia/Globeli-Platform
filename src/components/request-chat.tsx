"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import type { RequestMessage } from "@/types/database";

type Send = (requestId: string, body: string) => Promise<{ error?: string; message?: RequestMessage }>;

/**
 * Chat about one request. Used by the customer (/akun/permintaan/[code]) and staff (CMS).
 * New messages arrive live through Supabase Realtime (RLS applies).
 */
export function RequestChat({
  requestId,
  initial,
  viewer,
  send,
  placeholder = "Tulis pesan…",
}: {
  requestId: string;
  initial: RequestMessage[];
  viewer: "customer" | "staff";
  send: Send;
  placeholder?: string;
}) {
  const [messages, setMessages] = useState(initial);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const list = useRef<HTMLDivElement>(null);

  const add = (m: RequestMessage) => setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`request-${requestId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "request_messages", filter: `request_id=eq.${requestId}` },
        (payload) => add(payload.new as RequestMessage),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [requestId]);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [messages.length]);

  function submit() {
    const text = body.trim();
    if (!text) return;
    setError(null);
    start(async () => {
      const res = await send(requestId, text);
      if (res.error) return setError(res.error);
      if (res.message) add(res.message);
      setBody("");
    });
  }

  return (
    <div className="flex flex-col overflow-hidden rounded-[24px] bg-white ring-1 ring-silver-200">
      <div ref={list} className="max-h-[28rem] min-h-[14rem] flex-1 space-y-3 overflow-y-auto p-5" data-lenis-prevent>
        {messages.length === 0 && (
          <p className="py-10 text-center text-sm text-silver-500">
            {viewer === "customer" ? "Belum ada pesan. Tanyakan apa saja tentang permintaan ini." : "Belum ada pesan."}
          </p>
        )}
        {messages.map((m) => {
          const mine = m.sender_role === viewer;
          return (
            <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                  mine ? "rounded-br-md bg-ink-900 text-white" : "rounded-bl-md bg-silver-100 text-ink-800"
                }`}
              >
                {!mine && (
                  <p className="mb-0.5 text-[11px] font-bold text-brand-600">{m.sender_role === "staff" ? "Tim b'OrderLink" : "Pelanggan"}</p>
                )}
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                <p className={`mt-1 text-[10px] ${mine ? "text-white/50" : "text-silver-500"}`}>
                  {new Date(m.created_at).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
            </div>
          );
        })}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex items-end gap-2 border-t border-silver-200 bg-silver-50 p-3"
      >
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value.slice(0, 2000))}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          rows={1}
          placeholder={placeholder}
          aria-label="Pesan"
          className="input max-h-32 min-h-[44px] flex-1 resize-none"
        />
        <button type="submit" disabled={pending || !body.trim()} className="btn-accent h-11 shrink-0">
          {pending ? "…" : "Kirim"}
        </button>
      </form>
      {error && <p className="px-4 pb-3 text-sm font-medium text-red-600">{error}</p>}
    </div>
  );
}
