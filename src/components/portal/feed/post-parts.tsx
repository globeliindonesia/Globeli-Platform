"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { FeedPost } from "@/lib/portal/feed-shared";
import { portalError } from "@/lib/portal/shared";
import { KUDOS_BADGES, kudosOf, pollOf } from "@/lib/portal/social";
import { Avatar, PersonName } from "../avatar";
import { ICheck, IEye, IMegaphone } from "../icons";
import { Modal } from "../modal";
import { usePortal } from "../portal-context";
import { TimeAgo, useNow } from "../time";

function untilLabel(ms: number): string {
  const min = Math.ceil(ms / 60000);
  if (min < 60) return `${min} menit lagi`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} jam lagi`;
  return `${Math.round(h / 24)} hari lagi`;
}

/** Small overlapping avatars ("+3"). */
export function AvatarStack({ ids, max = 5 }: { ids: string[]; max?: number }) {
  const { person } = usePortal();
  return (
    <span className="flex items-center">
      {ids.slice(0, max).map((id, i) => (
        <span key={id} className={`rounded-full ring-2 ring-white ${i ? "-ml-2" : ""}`}>
          <Avatar person={person(id)} size="xs" />
        </span>
      ))}
      {ids.length > max && (
        <span className="-ml-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-silver-200 px-1 text-[10px] font-bold text-ink-800 ring-2 ring-white">
          +{ids.length - max}
        </span>
      )}
    </span>
  );
}

/** Poll with live results: vote (or change / take back the vote) by clicking an option. */
export function PollBlock({ post, onChange }: { post: FeedPost; onChange: (p: FeedPost) => void }) {
  const { me, supabase } = usePortal();
  const now = useNow(30_000);
  const poll = useMemo(() => pollOf(post.extra), [post.extra]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showVoters, setShowVoters] = useState(false);
  const stats = useMemo(() => {
    const voters = [...new Set(post.votes.map((v) => v.user_id))];
    const counts = (poll?.options ?? []).map((_, i) => post.votes.filter((v) => v.choice === i).length);
    return { voters, counts, top: Math.max(0, ...counts) };
  }, [post.votes, poll]);
  if (!poll) return null;

  const closesAt = poll.closes_at ? new Date(poll.closes_at).getTime() : null;
  const closed = closesAt !== null && closesAt <= now;
  const mine = post.votes.filter((v) => v.user_id === me.id).map((v) => v.choice);
  const showResults = mine.length > 0 || closed || post.author_id === me.id;
  const total = stats.voters.length;

  const vote = async (choice: number) => {
    if (closed || busy) return;
    const next = poll.multiple
      ? mine.includes(choice)
        ? mine.filter((c) => c !== choice)
        : [...mine, choice]
      : mine.includes(choice)
        ? []
        : [choice];
    const before = post;
    setBusy(true);
    setError(null);
    onChange({ ...post, votes: [...post.votes.filter((v) => v.user_id !== me.id), ...next.map((c) => ({ user_id: me.id, choice: c }))] });
    const { error: err } = await supabase.rpc("portal_vote", { p_post: post.id, p_choices: next });
    setBusy(false);
    if (err) {
      onChange(before);
      setError(portalError(err, "Gagal menyimpan pilihan."));
    }
  };

  return (
    <div className="mt-3 space-y-2">
      {poll.options.map((option, i) => {
        const count = stats.counts[i] ?? 0;
        const pct = total ? Math.round((count / total) * 100) : 0;
        const picked = mine.includes(i);
        const leader = showResults && count > 0 && count === stats.top;
        return (
          <button
            key={i}
            type="button"
            onClick={() => void vote(i)}
            disabled={closed}
            aria-pressed={picked}
            className={`relative flex w-full items-center gap-3 overflow-hidden rounded-2xl border px-4 py-3 text-left text-sm transition ${
              picked ? "border-brand-300 bg-brand-50/40" : "border-silver-200 bg-white hover:border-silver-300"
            } ${closed ? "cursor-default" : "hover:-translate-y-px"}`}
          >
            {showResults && (
              <span
                className={`poll-bar absolute inset-y-0 left-0 ${leader ? "bg-gradient-to-r from-brand-100 to-brand-200/70" : "bg-silver-100"}`}
                style={{ width: `${pct}%` }}
              />
            )}
            <span
              className={`relative flex h-5 w-5 shrink-0 items-center justify-center border-2 ${poll.multiple ? "rounded-md" : "rounded-full"} ${
                picked ? "border-brand-600 bg-brand-600 text-white" : "border-silver-300 bg-white"
              }`}
            >
              {picked && <ICheck className="h-3 w-3" strokeWidth={3} />}
            </span>
            <span className={`relative min-w-0 flex-1 ${leader ? "font-bold text-ink-900" : "font-medium text-ink-800"}`}>{option}</span>
            {showResults && (
              <span className="relative shrink-0 font-mono text-xs font-semibold text-ink-800 tabular-nums">
                {pct}% <span className="font-sans font-normal text-silver-500">({count})</span>
              </span>
            )}
          </button>
        );
      })}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-xs text-silver-500">
        {total > 0 ? (
          <button type="button" onClick={() => setShowVoters(true)} className="inline-flex items-center gap-2 font-semibold text-ink-800 hover:underline">
            <AvatarStack ids={stats.voters} max={4} />
            {total} orang memilih
          </button>
        ) : (
          <span>Belum ada yang memilih</span>
        )}
        <span>·</span>
        <span>{poll.multiple ? "Boleh pilih lebih dari satu" : "Pilih satu"}</span>
        <span>·</span>
        <span className={closed ? "font-semibold text-ink-800" : ""}>
          {closed ? "Polling ditutup" : closesAt ? `Berakhir ${untilLabel(closesAt - now)}` : "Tanpa batas waktu"}
        </span>
        {!showResults && <span className="w-full text-[11px]">Hasil terlihat setelah Anda memilih.</span>}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      <Modal open={showVoters} onClose={() => setShowVoters(false)} title="Hasil polling" size="sm">
        <div className="space-y-4 p-4">
          {poll.options.map((option, i) => {
            const ids = post.votes.filter((v) => v.choice === i).map((v) => v.user_id);
            return (
              <section key={i}>
                <h3 className="mb-2 flex items-center justify-between text-sm font-semibold text-ink-900">
                  {option}
                  <span className="text-xs font-normal text-silver-500">{ids.length} suara</span>
                </h3>
                {ids.length === 0 ? (
                  <p className="text-xs text-silver-500">Belum ada.</p>
                ) : (
                  <ul className="space-y-2">
                    {ids.map((id) => (
                      <VoterRow key={id} id={id} />
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      </Modal>
    </div>
  );
}

function VoterRow({ id }: { id: string }) {
  const { person } = usePortal();
  return (
    <li>
      <PersonName person={person(id)} size="sm" />
    </li>
  );
}

/** Appreciation card: badge, gradient and the people it is for. */
export function KudosBanner({ post }: { post: FeedPost }) {
  const { person } = usePortal();
  const badge = kudosOf(post.extra);
  if (!badge) return null;
  const b = KUDOS_BADGES[badge];
  const people = post.tagged.map((id) => person(id)).filter((p) => p !== null);
  return (
    <div className={`relative mt-3 overflow-hidden rounded-[22px] bg-gradient-to-br ${b.tone} p-5 text-white sm:p-6`}>
      <span className="absolute -top-10 -right-10 h-40 w-40 rounded-full bg-white/15" />
      <span className="absolute -bottom-16 left-10 h-40 w-40 rounded-full bg-white/10" />
      <span className="dot-grid absolute inset-0 opacity-20 invert" />
      <div className="relative flex items-center gap-4">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-4xl shadow-inner ring-1 ring-white/40 backdrop-blur">
          {b.emoji}
        </span>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-white/80">Apresiasi</p>
          <p className="font-display text-2xl leading-tight font-bold">{b.label}</p>
        </div>
      </div>
      {people.length > 0 && (
        <div className="relative mt-4 flex flex-wrap gap-2">
          {people.map((p) => (
            <Link
              key={p.id}
              href={`/admin/people/${p.id}`}
              className="inline-flex items-center gap-2 rounded-full bg-white/90 py-1 pr-3 pl-1 text-sm font-semibold text-ink-900 shadow-sm transition hover:bg-white"
            >
              <Avatar person={p} size="sm" />
              {p.name}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function AnnouncementRibbon() {
  return (
    <p className="bg-brand-gradient flex items-center gap-2 px-5 py-2 text-xs font-bold tracking-wide text-white">
      <IMegaphone className="h-4 w-4" />
      PENGUMUMAN
    </p>
  );
}

/**
 * "Dilihat": announcements show "Dibaca 5 dari 12" with a progress bar for everyone; other posts show a view count
 * (the list of viewers for the author and pimpinan).
 */
export function SeenBy({ post }: { post: FeedPost }) {
  const { me, people, person } = usePortal();
  const [open, setOpen] = useState(false);
  const audience = people.filter((p) => p.id !== post.author_id);
  const seenIds = new Set(post.views.map((v) => v.user_id));
  const seen = audience.filter((p) => seenIds.has(p.id));
  const canList = post.author_id === me.id || me.isOwner;
  const announcement = post.kind === "announcement";
  if (!announcement && post.views.length === 0) return null;

  const list = (
    <Modal open={open} onClose={() => setOpen(false)} title={announcement ? "Status dibaca" : "Dilihat oleh"} size="sm">
      <div className="space-y-4 p-4">
        <section>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-silver-500">Sudah melihat · {post.views.length}</h3>
          <ul className="space-y-2.5">
            {[...post.views]
              .sort((a, b) => b.seen_at.localeCompare(a.seen_at))
              .map((v) => (
                <li key={v.user_id}>
                  <PersonName person={person(v.user_id)} size="sm" subtitle={<TimeAgo value={v.seen_at} suffix=" lalu" />} />
                </li>
              ))}
          </ul>
        </section>
        {announcement && audience.length > seen.length && (
          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-silver-500">
              Belum melihat · {audience.length - seen.length}
            </h3>
            <ul className="space-y-2.5">
              {audience
                .filter((p) => !seenIds.has(p.id))
                .map((p) => (
                  <li key={p.id}>
                    <PersonName person={p} size="sm" />
                  </li>
                ))}
            </ul>
          </section>
        )}
      </div>
    </Modal>
  );

  if (announcement) {
    const pct = audience.length ? Math.round((seen.length / audience.length) * 100) : 0;
    return (
      <>
        <button
          type="button"
          onClick={() => canList && setOpen(true)}
          className={`mx-4 mt-3 flex w-[calc(100%-2rem)] items-center gap-3 rounded-2xl bg-silver-50 px-3 py-2 text-left ring-1 ring-silver-200 sm:mx-5 sm:w-[calc(100%-2.5rem)] ${
            canList ? "transition hover:bg-silver-100" : "cursor-default"
          }`}
        >
          <IEye className="h-4 w-4 shrink-0 text-brand-600" />
          <span className="min-w-0 flex-1">
            <span className="flex items-center justify-between text-xs font-semibold text-ink-800">
              Dibaca {seen.length} dari {audience.length} pegawai
              <span className="font-mono text-silver-500">{pct}%</span>
            </span>
            <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-silver-200">
              <span className="bg-brand-gradient poll-bar block h-full rounded-full" style={{ width: `${pct}%` }} />
            </span>
          </span>
          {seen.length > 0 && <AvatarStack ids={seen.map((p) => p.id)} max={3} />}
        </button>
        {canList && list}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => canList && setOpen(true)}
        title={`Dilihat ${post.views.length} orang`}
        className={`inline-flex items-center gap-1 text-xs text-silver-500 ${canList ? "hover:text-ink-900 hover:underline" : "cursor-default"}`}
      >
        <IEye className="h-3.5 w-3.5" />
        {post.views.length} dilihat
      </button>
      {canList && list}
    </>
  );
}
