"use client";

import Link from "next/link";
import {
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import type { PortalPerson } from "@/lib/portal/shared";
import { Avatar } from "./avatar";
import { usePortal } from "./portal-context";

const MENTION_AT_CARET = /(^|[\s(])@([a-z0-9._-]{0,30})$/i;
const MENTION_TOKEN = /@([a-z0-9][a-z0-9._-]{1,28}[a-z0-9])/gi;

/** What follows "@" when mentioning someone: their username if they have one, else their worker ID (BL-0002). */
export function mentionHandle(p: Pick<PortalPerson, "username" | "code">): string | null {
  return p.username || p.code || null;
}

/** Lower-cased username and worker ID → person, so both "@rina" and "@BL-0003" resolve. */
function handleMap(people: PortalPerson[]): Map<string, PortalPerson> {
  const map = new Map<string, PortalPerson>();
  for (const p of people) {
    if (p.code) map.set(p.code.toLowerCase(), p);
    if (p.username) map.set(p.username.toLowerCase(), p);
  }
  return map;
}

/** Ids of the people @mentioned in a text (by username or worker ID). */
export function extractMentions(text: string, people: PortalPerson[]): string[] {
  const byHandle = handleMap(people);
  const ids = new Set<string>();
  for (const m of text.matchAll(MENTION_TOKEN)) {
    const person = byHandle.get(m[1].toLowerCase());
    if (person) ids.add(person.id);
  }
  return [...ids];
}

export type MentionInputHandle = { focus: () => void; insert: (text: string) => void };

/**
 * Auto-growing textarea with @mention suggestions (by name, username or worker ID). `candidates` limits who can be
 * mentioned (e.g. chat members); defaults to everyone.
 */
export const MentionInput = forwardRef<
  MentionInputHandle,
  {
    value: string;
    onChange: (value: string) => void;
    candidates?: PortalPerson[];
    placeholder?: string;
    maxLength?: number;
    minRows?: number;
    maxHeight?: number;
    onEnter?: () => void;
    onPasteFiles?: (files: File[]) => void;
    menuPlacement?: "top" | "bottom";
    className?: string;
    autoFocus?: boolean;
    disabled?: boolean;
  }
>(function MentionInput(
  {
    value,
    onChange,
    candidates,
    placeholder,
    maxLength = 5000,
    minRows = 1,
    maxHeight = 220,
    onEnter,
    onPasteFiles,
    menuPlacement = "bottom",
    className = "",
    autoFocus,
    disabled,
  },
  ref,
) {
  const { people, me } = usePortal();
  const area = useRef<HTMLTextAreaElement>(null);
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const pool = useMemo(() => (candidates ?? people).filter((p) => mentionHandle(p) && p.id !== me.id), [candidates, people, me.id]);

  const suggestions = useMemo(() => {
    if (query === null) return [];
    const q = query.toLowerCase();
    return pool
      .filter(
        (p) =>
          !q ||
          mentionHandle(p)!.toLowerCase().startsWith(q) ||
          (p.code?.toLowerCase().startsWith(q) ?? false) ||
          p.name.toLowerCase().split(/\s+/).some((w) => w.startsWith(q)) ||
          p.name.toLowerCase().includes(q),
      )
      .slice(0, 6);
  }, [pool, query]);

  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? "auto" : "hidden";
  }, [value, maxHeight]);

  const detect = (text: string, caret: number) => {
    const m = text.slice(0, caret).match(MENTION_AT_CARET);
    setQuery(m ? m[2] : null);
    setActive(0);
  };

  const insertAtCaret = (text: string) => {
    const el = area.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const next = value.slice(0, start) + text + value.slice(end);
    onChange(next.slice(0, maxLength));
    requestAnimationFrame(() => {
      el?.focus();
      const pos = start + text.length;
      el?.setSelectionRange(pos, pos);
    });
  };

  useImperativeHandle(ref, () => ({ focus: () => area.current?.focus(), insert: insertAtCaret }));

  const pick = (p: PortalPerson) => {
    const el = area.current;
    const caret = el?.selectionStart ?? value.length;
    const before = value.slice(0, caret).replace(MENTION_AT_CARET, (_m, lead) => `${lead}@${mentionHandle(p)} `);
    const next = before + value.slice(caret);
    onChange(next.slice(0, maxLength));
    setQuery(null);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(before.length, before.length);
    });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (suggestions.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActive((a) => (a + 1) % suggestions.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setActive((a) => (a - 1 + suggestions.length) % suggestions.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        pick(suggestions[active]);
        return;
      }
      if (e.key === "Escape") {
        setQuery(null);
        return;
      }
    }
    if (onEnter && e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      onEnter();
    }
  };

  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    if (!onPasteFiles) return;
    const files = [...e.clipboardData.files];
    if (files.length) {
      e.preventDefault();
      onPasteFiles(files);
    }
  };

  return (
    <div className="relative min-w-0 flex-1">
      <textarea
        ref={area}
        value={value}
        rows={minRows}
        maxLength={maxLength}
        placeholder={placeholder}
        autoFocus={autoFocus}
        disabled={disabled}
        onChange={(e) => {
          onChange(e.target.value);
          detect(e.target.value, e.target.selectionStart);
        }}
        onKeyDown={onKeyDown}
        onKeyUp={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") detect(value, e.currentTarget.selectionStart);
        }}
        onClick={(e) => detect(value, e.currentTarget.selectionStart)}
        onBlur={() => setTimeout(() => setQuery(null), 150)}
        onPaste={onPaste}
        className={`block w-full resize-none bg-transparent text-[15px] leading-relaxed text-ink-900 outline-none placeholder:text-silver-500 ${className}`}
      />
      {suggestions.length > 0 && (
        <ul
          className={`absolute left-0 z-40 w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl bg-white p-1 shadow-[0_24px_60px_-20px_rgba(22,22,23,0.45)] ring-1 ring-silver-200 ${
            menuPlacement === "top" ? "bottom-full mb-2" : "top-full mt-2"
          }`}
          role="listbox"
        >
          <li className="px-3 pt-1.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-silver-500">Sebut orang</li>
          {suggestions.map((p, i) => (
            <li key={p.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(p)}
                onMouseEnter={() => setActive(i)}
                className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left ${i === active ? "bg-silver-100" : ""}`}
              >
                <Avatar person={p} size="sm" />
                <span className="min-w-0 leading-tight">
                  <span className="block truncate text-sm font-semibold text-ink-900">{p.name}</span>
                  <span className="block truncate text-xs text-silver-500">
                    {p.username ? `@${p.username}` : p.code} · {p.position ?? "Pegawai"}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
});

const TOKEN = /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])|(@[a-z0-9][a-z0-9._-]{1,28}[a-z0-9])|((?<![\p{L}\p{N}_&/])#[\p{L}\p{N}_]{2,40})/giu;

/** Text with clickable links, @mentions and (feed) #hashtags (never renders HTML). */
export function RichBody({
  text,
  className = "",
  clamp,
  dark = false,
  tags = false,
}: {
  text: string;
  className?: string;
  clamp?: number;
  /** Light text on a dark chat bubble or a coloured post background. */
  dark?: boolean;
  /** Link #hashtags to the feed filtered by that tag. */
  tags?: boolean;
}) {
  const { people } = usePortal();
  const [expanded, setExpanded] = useState(false);
  const byHandle = useMemo(() => handleMap(people), [people]);
  const cut = clamp && !expanded && text.length > clamp ? text.slice(0, clamp).replace(/\s+\S*$/, "") : text;

  const parts: ReactNode[] = [];
  let last = 0;
  for (const m of cut.matchAll(TOKEN)) {
    const i = m.index ?? 0;
    if (i > last) parts.push(cut.slice(last, i));
    if (m[1]) {
      parts.push(
        <a key={i} href={m[1]} target="_blank" rel="noreferrer" className={`break-all font-medium underline-offset-2 hover:underline ${dark ? "text-brand-300 underline" : "text-brand-700"}`}>
          {m[1].replace(/^https?:\/\/(www\.)?/, "").slice(0, 60)}
          {m[1].replace(/^https?:\/\/(www\.)?/, "").length > 60 ? "…" : ""}
        </a>,
      );
    } else if (m[3]) {
      const tag = m[3].slice(1);
      parts.push(
        tags && /\p{L}/u.test(tag) ? (
          <Link
            key={i}
            href={`/admin?tag=${encodeURIComponent(tag.toLowerCase())}`}
            className={`font-semibold hover:underline ${dark ? "text-white underline decoration-white/40" : "text-sky-700"}`}
          >
            {m[3]}
          </Link>
        ) : (
          m[3]
        ),
      );
    } else {
      const person = byHandle.get(m[2].slice(1).toLowerCase());
      parts.push(
        person ? (
          <Link
            key={i}
            href={`/admin/people/${person.id}`}
            className={`rounded-md px-1 font-semibold ${dark ? "bg-white/15 text-white hover:bg-white/25" : "bg-brand-50 text-brand-700 hover:bg-brand-100"}`}
            title={`${person.name} · ${person.position ?? "Pegawai"}`}
          >
            @{person.name}
          </Link>
        ) : (
          m[2]
        ),
      );
    }
    last = i + m[0].length;
  }
  if (last < cut.length) parts.push(cut.slice(last));

  return (
    <div className={`break-words whitespace-pre-wrap ${className}`}>
      {parts}
      {cut !== text && (
        <>
          {"… "}
          <button type="button" onClick={() => setExpanded(true)} className={`font-semibold hover:underline ${dark ? "text-white" : "text-ink-900"}`}>
            Lihat selengkapnya
          </button>
        </>
      )}
    </div>
  );
}
