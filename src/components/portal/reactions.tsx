"use client";

import { useMemo, useRef, useState } from "react";
import { PersonName } from "./avatar";
import { ReactionPicker } from "./emoji";
import { Modal } from "./modal";
import { Popover } from "./popover";
import { usePortal } from "./portal-context";

export type Reaction = { user_id: string; emoji: string };

export const REACTION_LABELS: Record<string, string> = {
  "👍": "Suka",
  "❤️": "Love",
  "😂": "Haha",
  "😮": "Wow",
  "😢": "Sedih",
  "🙏": "Makasih",
  "🔥": "Mantap",
  "👏": "Keren",
};

export function groupReactions(reactions: Reaction[]) {
  const map = new Map<string, number>();
  for (const r of reactions) map.set(r.emoji, (map.get(r.emoji) ?? 0) + 1);
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}

/**
 * "Suka" button: click toggles 👍 (or removes your reaction); hover or long-press opens the emoji choices.
 */
export function ReactButton({
  mine,
  onReact,
  compact = false,
}: {
  mine: string | null;
  onReact: (emoji: string | null) => void;
  compact?: boolean;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const hover = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPress = useRef(false);

  const startHover = () => {
    if (hover.current) clearTimeout(hover.current);
    hover.current = setTimeout(() => setOpen(true), 450);
  };
  const stopHover = () => {
    if (hover.current) clearTimeout(hover.current);
  };

  return (
    <>
      <button
        ref={ref}
        type="button"
        onMouseEnter={startHover}
        onMouseLeave={stopHover}
        onTouchStart={() => {
          longPress.current = false;
          hover.current = setTimeout(() => {
            longPress.current = true;
            setOpen(true);
          }, 450);
        }}
        onTouchEnd={stopHover}
        onContextMenu={(e) => {
          e.preventDefault();
          setOpen(true);
        }}
        onClick={() => {
          stopHover();
          if (longPress.current) {
            longPress.current = false;
            return;
          }
          onReact(mine ? null : "👍");
        }}
        className={
          compact
            ? `text-xs font-semibold transition ${mine ? "text-brand-700" : "text-silver-600 hover:text-ink-900"}`
            : `inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition hover:bg-silver-100 ${
                mine ? "text-brand-700" : "text-silver-600"
              }`
        }
      >
        {!compact && <span className={`text-lg leading-none ${mine ? "" : "grayscale"}`}>{mine ?? "👍"}</span>}
        {compact && mine ? `${mine} ${REACTION_LABELS[mine] ?? "Suka"}` : mine ? (REACTION_LABELS[mine] ?? "Suka") : "Suka"}
      </button>
      <Popover anchor={ref} open={open} onClose={() => setOpen(false)} className="rounded-full">
        <ReactionPicker
          current={mine}
          onPick={(e) => {
            onReact(e === mine ? null : e);
            setOpen(false);
          }}
        />
      </Popover>
    </>
  );
}

/** Stacked emoji + count; click shows who reacted with what. */
export function ReactionSummary({ reactions, className = "" }: { reactions: Reaction[]; className?: string }) {
  const [open, setOpen] = useState(false);
  const groups = useMemo(() => groupReactions(reactions), [reactions]);
  if (reactions.length === 0) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1.5 text-sm text-silver-600 hover:text-ink-900 hover:underline ${className}`}
      >
        <span className="flex -space-x-1">
          {groups.slice(0, 3).map(([e]) => (
            <span key={e} className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-sm ring-2 ring-white">
              {e}
            </span>
          ))}
        </span>
        {reactions.length}
      </button>
      <ReactionsDialog open={open} onClose={() => setOpen(false)} reactions={reactions} />
    </>
  );
}

export function ReactionsDialog({ open, onClose, reactions }: { open: boolean; onClose: () => void; reactions: Reaction[] }) {
  const { person } = usePortal();
  const [tab, setTab] = useState<string>("all");
  const groups = groupReactions(reactions);
  const list = tab === "all" ? reactions : reactions.filter((r) => r.emoji === tab);
  return (
    <Modal open={open} onClose={onClose} title="Reaksi" size="sm">
      <div className="flex gap-1 overflow-x-auto border-b border-silver-100 px-4 py-2">
        <button
          type="button"
          onClick={() => setTab("all")}
          className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold ${tab === "all" ? "bg-ink-900 text-white" : "text-ink-800 hover:bg-silver-100"}`}
        >
          Semua {reactions.length}
        </button>
        {groups.map(([e, n]) => (
          <button
            key={e}
            type="button"
            onClick={() => setTab(e)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold ${tab === e ? "bg-ink-900 text-white" : "text-ink-800 hover:bg-silver-100"}`}
          >
            {e} {n}
          </button>
        ))}
      </div>
      <ul className="divide-y divide-silver-100 px-4">
        {list.map((r) => (
          <li key={`${r.user_id}-${r.emoji}`} className="flex items-center justify-between gap-3 py-3">
            <PersonName person={person(r.user_id)} size="sm" />
            <span className="text-xl">{r.emoji}</span>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

/** Chips under a chat message or comment: emoji + count, yours highlighted; click toggles. */
export function ReactionChips({
  reactions,
  me,
  onToggle,
  dark = false,
}: {
  reactions: Reaction[];
  me: string;
  onToggle: (emoji: string) => void;
  dark?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const groups = groupReactions(reactions);
  if (groups.length === 0) return null;
  const mine = reactions.find((r) => r.user_id === me)?.emoji;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {groups.map(([e, n]) => (
        <button
          key={e}
          type="button"
          onClick={() => onToggle(e)}
          onContextMenu={(ev) => {
            ev.preventDefault();
            setOpen(true);
          }}
          className={`inline-flex h-6 items-center gap-1 rounded-full px-1.5 text-xs font-semibold shadow-sm transition ${
            mine === e
              ? "bg-brand-50 text-brand-700 ring-1 ring-brand-200"
              : dark
                ? "bg-ink-800 text-white ring-1 ring-white/10"
                : "bg-white text-ink-800 ring-1 ring-silver-200 hover:bg-silver-50"
          }`}
        >
          <span className="text-sm leading-none">{e}</span>
          {n > 1 && n}
        </button>
      ))}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-[11px] font-semibold text-silver-500 hover:text-ink-900"
        aria-label="Lihat siapa saja"
      >
        ···
      </button>
      <ReactionsDialog open={open} onClose={() => setOpen(false)} reactions={reactions} />
    </span>
  );
}
