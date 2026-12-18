"use client";

/* eslint-disable @next/next/no-img-element -- story media from Supabase Storage (signed URLs) */
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { channelTopic, fireAndForget } from "@/lib/portal/shared";
import { STORY_BACKGROUNDS, STORY_SELECT, type Story } from "@/lib/portal/stories-shared";
import { Avatar, PersonName } from "./avatar";
import { QUICK_REACTIONS } from "./emoji";
import { ICamera, IEye, IImage, IMute, IPause, IPlay, IPlus, ISend, ITrash, IType, IVolume, IX } from "./icons";
import { removeMedia, UNREADABLE_PHOTO, uploadMedia, useMediaState } from "./media";
import { Modal } from "./modal";
import { usePortal } from "./portal-context";
import { TimeAgo } from "./time";

const DURATION = 6000;

type Group = { authorId: string; stories: Story[]; seen: boolean };

function groupStories(stories: Story[], seen: Set<string>, me: string): Group[] {
  const map = new Map<string, Story[]>();
  for (const s of [...stories].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    map.set(s.author_id, [...(map.get(s.author_id) ?? []), s]);
  }
  const groups = [...map.entries()].map(([authorId, list]) => ({
    authorId,
    stories: list,
    seen: authorId === me || list.every((s) => seen.has(s.id)),
  }));
  const latest = (g: Group) => g.stories[g.stories.length - 1].created_at;
  return groups.sort(
    (a, b) =>
      Number(b.authorId === me) - Number(a.authorId === me) || Number(a.seen) - Number(b.seen) || latest(b).localeCompare(latest(a)),
  );
}

// Bar ----------------------------------------------------------------------------------------------------------

export function StoriesBar({ initialStories, initialSeen }: { initialStories: Story[]; initialSeen: string[] }) {
  const { me, person, supabase } = usePortal();
  const [stories, setStories] = useState(initialStories);
  const [seen, setSeen] = useState(() => new Set(initialSeen));
  // The order changes as stories get seen: the viewer works on a snapshot taken when it opens.
  const [viewer, setViewer] = useState<{ groups: Group[]; group: number; story: number } | null>(null);
  const [creating, setCreating] = useState(false);
  const groups = useMemo(() => groupStories(stories, seen, me.id), [stories, seen, me.id]);
  const mine = groups.find((g) => g.authorId === me.id);

  const reload = useCallback(async () => {
    const { data } = await supabase
      .from("portal_stories")
      .select(STORY_SELECT)
      .gt("expires_at", new Date().toISOString())
      .order("created_at");
    if (data) setStories(data);
  }, [supabase]);

  // Live: new and deleted stories from everyone.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const later = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void reload(), 400);
    };
    const channel = supabase
      .channel(channelTopic("stories"))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "portal_stories" }, later)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "portal_stories" }, (payload) => {
        const id = (payload.old as { id?: string }).id;
        if (id) setStories((list) => list.filter((s) => s.id !== id));
      })
      .subscribe();
    return () => {
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [supabase, reload]);

  const open = (index: number) => {
    const g = groups[index];
    const first = g.authorId === me.id ? 0 : Math.max(0, g.stories.findIndex((s) => !seen.has(s.id)));
    setViewer({ groups, group: index, story: first });
  };
  const markSeen = useCallback((id: string) => setSeen((s) => (s.has(id) ? s : new Set(s).add(id))), []);

  return (
    <section className="card-float rounded-[24px] p-4">
      <div className="-mx-1 flex gap-4 overflow-x-auto px-1 pb-1" data-lenis-prevent>
        <div className="flex w-[72px] shrink-0 flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={() => (mine ? open(groups.indexOf(mine)) : setCreating(true))}
            className="relative"
            aria-label={mine ? "Lihat story Anda" : "Buat story"}
          >
            <Avatar person={me} size="lg" ring={Boolean(mine)} className="h-16! w-16!" />
            <span
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                setCreating(true);
              }}
              onKeyDown={(e) => e.key === "Enter" && setCreating(true)}
              className="absolute -right-0.5 -bottom-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-white ring-[3px] ring-white"
              aria-label="Tambah story"
            >
              <IPlus className="h-3.5 w-3.5" />
            </span>
          </button>
          <span className="w-full truncate text-center text-xs font-medium text-ink-800">Story Anda</span>
        </div>
        {groups.map((g, i) => {
          if (g.authorId === me.id) return null;
          const p = person(g.authorId);
          return (
            <button key={g.authorId} type="button" onClick={() => open(i)} className="flex w-[72px] shrink-0 flex-col items-center gap-1.5">
              <span className={`rounded-full p-[2.5px] ${g.seen ? "bg-silver-300" : "bg-brand-gradient"}`}>
                <span className="block rounded-full bg-white p-[2px]">
                  <Avatar person={p} size="lg" className="h-14! w-14!" />
                </span>
              </span>
              <span className={`w-full truncate text-center text-xs ${g.seen ? "text-silver-500" : "font-semibold text-ink-900"}`}>
                {p?.name.split(" ")[0] ?? "?"}
              </span>
            </button>
          );
        })}
        {groups.filter((g) => g.authorId !== me.id).length === 0 && (
          <p className="flex items-center self-center px-2 text-sm text-silver-500">
            Belum ada story hari ini. Bagikan momen kerja Anda, hilang otomatis dalam 24 jam.
          </p>
        )}
      </div>

      {viewer && (
        <StoryViewer
          groups={viewer.groups}
          start={{ group: viewer.group, story: viewer.story }}
          onClose={() => setViewer(null)}
          onSeen={markSeen}
          onDeleted={(id) => setStories((l) => l.filter((s) => s.id !== id))}
        />
      )}
      <StoryCreator
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={() => {
          setCreating(false);
          void reload();
        }}
      />
    </section>
  );
}

// Viewer -------------------------------------------------------------------------------------------------------

function StoryMedia({
  story,
  paused,
  muted,
  onReady,
  onDuration,
  onEnded,
}: {
  story: Story;
  paused: boolean;
  muted: boolean;
  /** Called with the story id once the photo / video can be shown: the progress bar waits for it. */
  onReady: (id: string) => void;
  onDuration: (ms: number) => void;
  onEnded: () => void;
}) {
  const { url: src, failed: unsigned, retry } = useMediaState(story.media_path ? { path: story.media_path } : null);
  const [loaded, setLoaded] = useState<string | null>(null);
  const [broken, setBroken] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (paused) v.pause();
    else void v.play().catch(() => {});
  }, [paused, src]);

  if (!story.media_path) {
    return (
      <div className={`flex h-full w-full items-center justify-center p-10 ${STORY_BACKGROUNDS[story.background] ?? STORY_BACKGROUNDS[0]}`}>
        <p className="text-center font-display text-2xl leading-snug font-bold whitespace-pre-wrap sm:text-3xl">{story.caption}</p>
      </div>
    );
  }

  const ready = src !== null && loaded === src;
  const failed = unsigned || (src !== null && broken === src);
  const onLoad = () => {
    if (!src) return;
    setLoaded(src);
    onReady(story.id);
  };
  const onError = () => {
    if (!src) return;
    // The local copy from the upload is gone: load the stored file instead.
    if (src.startsWith("blob:")) return retry();
    setBroken(src);
  };

  if (failed) {
    return (
      <div className="relative z-10 m-auto flex max-w-[260px] flex-col items-center gap-3 px-6 text-center text-white">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10">
          <IImage className="h-6 w-6 text-white/70" />
        </span>
        <p className="text-sm font-semibold">{story.media_kind === "video" ? "Video" : "Foto"} tidak bisa dimuat</p>
        <p className="text-xs text-white/60">Periksa koneksi Anda lalu coba lagi.</p>
        <button
          type="button"
          onClick={() => {
            setBroken(null);
            retry();
          }}
          className="rounded-full bg-white/15 px-4 py-2 text-sm font-semibold hover:bg-white/25"
        >
          Coba lagi
        </button>
      </div>
    );
  }

  return (
    <>
      {src &&
        (story.media_kind === "video" ? (
          <video
            key={src}
            ref={video}
            src={src}
            muted={muted}
            playsInline
            autoPlay
            onLoadedData={onLoad}
            onError={onError}
            onLoadedMetadata={(e) => onDuration(Math.min(60000, (e.currentTarget.duration || 6) * 1000))}
            onEnded={onEnded}
            className={`h-full w-full object-contain transition-opacity ${ready ? "" : "opacity-0"}`}
          />
        ) : (
          <img
            key={src}
            src={src}
            alt={story.caption ?? "Story"}
            onLoad={onLoad}
            onError={onError}
            className={`h-full w-full object-contain transition-opacity ${ready ? "" : "opacity-0"}`}
          />
        ))}
      {!ready && (
        <span
          role="status"
          aria-label="Memuat story"
          className="absolute top-1/2 left-1/2 -mt-5 -ml-5 h-10 w-10 animate-spin rounded-full border-2 border-white/30 border-t-white"
        />
      )}
    </>
  );
}

function StoryViewer({
  groups,
  start,
  onClose,
  onSeen,
  onDeleted,
}: {
  groups: Group[];
  start: { group: number; story: number };
  onClose: () => void;
  onSeen: (id: string) => void;
  onDeleted: (id: string) => void;
}) {
  const { me, person, supabase } = usePortal();
  const router = useRouter();
  const [pos, setPos] = useState(start);
  const [progress, setProgress] = useState(0);
  const [held, setHeld] = useState(false);
  const [typing, setTyping] = useState(false);
  const [muted, setMuted] = useState(true);
  const [duration, setDuration] = useState(DURATION);
  const [reply, setReply] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [viewers, setViewers] = useState<{ viewer_id: string; reaction: string | null; viewed_at: string }[] | null>(null);
  const [showViewers, setShowViewers] = useState(false);
  const [readyId, setReadyId] = useState<string | null>(null);
  const group = groups[pos.group];
  const story = group?.stories[pos.story];
  const author = person(group?.authorId);
  const isMine = group?.authorId === me.id;
  // A photo / video story only starts counting down once it is on screen (slow networks, large files).
  const ready = !story?.media_path || readyId === story.id;
  const paused = held || typing || showViewers || !ready;

  const elapsed = useRef(0);
  const next = useCallback(() => {
    elapsed.current = 0;
    setProgress(0);
    setDuration(DURATION);
    const g = groups[pos.group];
    if (g && pos.story < g.stories.length - 1) setPos({ ...pos, story: pos.story + 1 });
    else if (pos.group < groups.length - 1) setPos({ group: pos.group + 1, story: 0 });
    else onClose();
  }, [groups, pos, onClose]);
  const prev = () => {
    elapsed.current = 0;
    setProgress(0);
    setDuration(DURATION);
    if (pos.story > 0) setPos({ ...pos, story: pos.story - 1 });
    else if (pos.group > 0) setPos({ group: pos.group - 1, story: Math.max(0, groups[pos.group - 1].stories.length - 1) });
  };

  // Progress timer (paused while holding, typing or looking at the viewers).
  useEffect(() => {
    if (!story || paused) return;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      elapsed.current += now - last;
      last = now;
      const p = Math.min(1, elapsed.current / duration);
      setProgress(p);
      if (p >= 1) return next();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [story, paused, duration, next]);

  // Record the view once.
  useEffect(() => {
    if (!story) return;
    onSeen(story.id);
    if (story.author_id !== me.id) {
      fireAndForget(
        supabase
          .from("portal_story_views")
          .upsert({ story_id: story.id, viewer_id: me.id }, { onConflict: "story_id,viewer_id", ignoreDuplicates: true }),
      );
    }
  }, [story, me.id, supabase, onSeen]);

  // Viewers of my story.
  useEffect(() => {
    if (!story || !isMine) return;
    let alive = true;
    void supabase
      .from("portal_story_views")
      .select("viewer_id, reaction, viewed_at")
      .eq("story_id", story.id)
      .order("viewed_at", { ascending: false })
      .then(({ data }) => alive && setViewers(data ?? []));
    // New viewers and reactions show up while the list is open.
    const channel = supabase
      .channel(channelTopic(`story-views-${story.id}`))
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "portal_story_views", filter: `story_id=eq.${story.id}` },
        ({ new: row }) => {
          const v = row as { viewer_id?: string; reaction: string | null; viewed_at: string };
          if (!alive || !v.viewer_id) return;
          setViewers((list) => [
            { viewer_id: v.viewer_id!, reaction: v.reaction, viewed_at: v.viewed_at },
            ...(list ?? []).filter((x) => x.viewer_id !== v.viewer_id),
          ]);
        },
      )
      .subscribe();
    return () => {
      alive = false;
      void supabase.removeChannel(channel);
    };
  }, [story, isMine, supabase]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (typing) return;
      if (showViewers) {
        if (e.key === "Escape") setShowViewers(false);
        return;
      }
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
    // prev is recreated every render; the handler only needs the latest closure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typing, showViewers, next, onClose]);

  const openProfile = (id: string | null | undefined) => {
    if (!id) return;
    onClose();
    router.push(`/admin/people/${id}`);
  };

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 1800);
  };

  const react = async (emoji: string) => {
    if (!story) return;
    await supabase
      .from("portal_story_views")
      .upsert({ story_id: story.id, viewer_id: me.id, reaction: emoji }, { onConflict: "story_id,viewer_id" });
    flash(`${emoji} terkirim`);
  };

  const sendReply = async () => {
    const text = reply.trim();
    if (!text || !story) return;
    const { data: conv } = await supabase.rpc("portal_open_direct", { p_other: story.author_id });
    if (!conv) return flash("Gagal mengirim.");
    const { error } = await supabase
      .from("portal_messages")
      .insert({ conversation_id: conv, sender_id: me.id, body: text, story_id: story.id });
    if (error) return flash("Gagal mengirim.");
    setReply("");
    setTyping(false);
    flash("Balasan terkirim ke chat");
  };

  const remove = async () => {
    if (!story || !confirm("Hapus story ini?")) return;
    const { error } = await supabase.from("portal_stories").delete().eq("id", story.id);
    if (error) return flash("Gagal menghapus.");
    if (story.media_path) void removeMedia(supabase, [{ kind: "image", path: story.media_path }]);
    onDeleted(story.id);
    onClose();
  };

  if (!group || !story) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-ink-900/95 backdrop-blur-md">
      <div className="relative flex h-full w-full max-w-[460px] flex-col overflow-hidden bg-black sm:h-[92vh] sm:rounded-[28px]">
        {/* progress */}
        <div className="absolute inset-x-3 top-3 z-20 flex gap-1">
          {group.stories.map((s, i) => (
            <span key={s.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30">
              <span
                className="block h-full rounded-full bg-white"
                style={{ width: `${i < pos.story ? 100 : i === pos.story ? progress * 100 : 0}%` }}
              />
            </span>
          ))}
        </div>
        {/* header */}
        <div className="absolute inset-x-3 top-6 z-20 flex items-center gap-3 rounded-2xl bg-gradient-to-b from-black/40 to-transparent px-1 pt-2 pb-6">
          <button
            type="button"
            onClick={() => openProfile(author?.id)}
            disabled={!author}
            className="group/author flex min-w-0 flex-1 items-center gap-3 rounded-2xl text-left"
            aria-label={author ? `Buka profil ${author.name}` : undefined}
          >
            <Avatar person={author} size="sm" />
            <span className="min-w-0 flex-1 leading-tight text-white">
              <span className="block truncate text-sm font-semibold group-hover/author:underline">{author?.name ?? "Akun dihapus"}</span>
              <span className="block truncate text-[11px] text-white/70">
                {author?.position ?? "Pegawai"} · <TimeAgo value={story.created_at} />
              </span>
            </span>
          </button>
          {story.media_kind === "video" && (
            <button type="button" onClick={() => setMuted((m) => !m)} className="rounded-full p-2 text-white hover:bg-white/15" aria-label={muted ? "Bunyikan" : "Bisukan"}>
              {muted ? <IMute className="h-5 w-5" /> : <IVolume className="h-5 w-5" />}
            </button>
          )}
          <button type="button" onClick={() => setHeld((h) => !h)} className="rounded-full p-2 text-white hover:bg-white/15" aria-label={held ? "Lanjut" : "Jeda"}>
            {held ? <IPlay className="h-5 w-5" /> : <IPause className="h-5 w-5" />}
          </button>
          {(isMine || me.isOwner) && (
            <button type="button" onClick={remove} className="rounded-full p-2 text-white hover:bg-white/15" aria-label="Hapus story">
              <ITrash className="h-5 w-5" />
            </button>
          )}
          <button type="button" onClick={onClose} className="rounded-full p-2 text-white hover:bg-white/15" aria-label="Tutup">
            <IX className="h-5 w-5" />
          </button>
        </div>

        {/* media + tap zones */}
        <div className="relative flex min-h-0 flex-1 items-center justify-center">
          <StoryMedia
            key={story.id}
            story={story}
            paused={paused}
            muted={muted}
            onReady={setReadyId}
            onDuration={setDuration}
            onEnded={next}
          />
          <button
            type="button"
            aria-label="Sebelumnya"
            className="absolute inset-y-0 left-0 w-1/3"
            onClick={prev}
            onPointerDown={() => setHeld(true)}
            onPointerUp={() => setHeld(false)}
            onPointerLeave={() => setHeld(false)}
          />
          <button
            type="button"
            aria-label="Berikutnya"
            className="absolute inset-y-0 right-0 w-2/3"
            onClick={next}
            onPointerDown={() => setHeld(true)}
            onPointerUp={() => setHeld(false)}
            onPointerLeave={() => setHeld(false)}
          />
          {story.media_path && story.caption && (
            <p className="pointer-events-none absolute inset-x-4 bottom-4 rounded-2xl bg-black/45 px-4 py-2.5 text-center text-sm text-white backdrop-blur">
              {story.caption}
            </p>
          )}
          {toast && (
            <p className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/70 px-4 py-2 text-sm font-semibold text-white">
              {toast}
            </p>
          )}
        </div>

        {/* footer */}
        <div className="z-20 bg-black px-3 pt-2 pb-4">
          {isMine ? (
            <button
              type="button"
              onClick={() => setShowViewers(true)}
              className="flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-white hover:bg-white/10"
            >
              <IEye className="h-5 w-5" />
              Dilihat {viewers?.length ?? 0}
              {viewers && viewers.some((v) => v.reaction) && (
                <span className="ml-1">{[...new Set(viewers.map((v) => v.reaction).filter(Boolean))].slice(0, 4).join("")}</span>
              )}
            </button>
          ) : (
            <div className="space-y-2">
              <div className="flex justify-around">
                {QUICK_REACTIONS.slice(0, 6).map((e) => (
                  <button key={e} type="button" onClick={() => react(e)} className="text-2xl transition hover:scale-125">
                    {e}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  onFocus={() => setTyping(true)}
                  onBlur={() => !reply && setTyping(false)}
                  onKeyDown={(e) => e.key === "Enter" && sendReply()}
                  maxLength={1000}
                  placeholder={`Balas ke ${author?.name.split(" ")[0] ?? ""}…`}
                  className="h-11 min-w-0 flex-1 rounded-full border border-white/30 bg-transparent px-4 text-sm text-white outline-none placeholder:text-white/60 focus:border-white"
                />
                <button
                  type="button"
                  onClick={sendReply}
                  disabled={!reply.trim()}
                  className="flex h-11 w-11 items-center justify-center rounded-full text-white hover:bg-white/10 disabled:opacity-40"
                  aria-label="Kirim balasan"
                >
                  <ISend className="h-5 w-5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Viewers of my story: a sheet inside the viewer so it is never hidden behind it. */}
        {showViewers && (
          <div className="absolute inset-0 z-30 flex flex-col justify-end bg-black/50" onClick={() => setShowViewers(false)}>
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Yang melihat story"
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[72%] flex-col rounded-t-[28px] bg-white text-ink-900 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3 border-b border-silver-100 px-5 pt-4 pb-3">
                <div>
                  <p className="text-base font-bold">Dilihat {viewers?.length ?? 0} orang</p>
                  <p className="text-xs text-silver-500">Ketuk nama untuk membuka profilnya.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowViewers(false)}
                  className="rounded-full p-2 text-silver-500 hover:bg-silver-100 hover:text-ink-900"
                  aria-label="Tutup daftar"
                >
                  <IX className="h-5 w-5" />
                </button>
              </div>
              {viewers === null ? (
                <p className="p-8 text-center text-sm text-silver-500">Memuat…</p>
              ) : viewers.length > 0 ? (
                <ul className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
                  {viewers.map((v) => {
                    const p = person(v.viewer_id);
                    return (
                      <li key={v.viewer_id}>
                        <button
                          type="button"
                          onClick={() => openProfile(v.viewer_id)}
                          disabled={!p}
                          className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left hover:bg-silver-50 disabled:cursor-default"
                        >
                          <span className="min-w-0 flex-1">
                            <PersonName person={p} size="sm" link={false} subtitle={<TimeAgo value={v.viewed_at} />} />
                          </span>
                          {v.reaction && <span className="text-xl">{v.reaction}</span>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="p-8 text-center text-sm text-silver-500">Belum ada yang melihat.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

// Creator ------------------------------------------------------------------------------------------------------

function StoryCreator({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const { me, supabase } = usePortal();
  const [mode, setMode] = useState<"media" | "text">("media");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [background, setBackground] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const reset = () => {
    if (preview) URL.revokeObjectURL(preview);
    setFile(null);
    setPreview(null);
    setCaption("");
    setError(null);
    setBusy(false);
  };
  const close = () => {
    reset();
    onClose();
  };

  const choose = (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith("image/") && !f.type.startsWith("video/")) return setError("Pilih foto atau video.");
    if (preview) URL.revokeObjectURL(preview);
    setFile(f);
    setPreview(URL.createObjectURL(f));
    setError(null);
  };

  const publish = async () => {
    setBusy(true);
    setError(null);
    try {
      let media: { path: string; kind: "image" | "video" } | null = null;
      if (mode === "media") {
        if (!file) throw new Error("Pilih foto atau video dulu.");
        const kind = file.type.startsWith("video/") ? "video" : "image";
        // Stories fill a phone screen: 1920 px on the long side is plenty and keeps them quick to open.
        const a = await uploadMedia(supabase, `stories/${me.id}/`, file, kind, { maxSide: 1920, imageRequired: kind === "image" });
        media = { path: a.path!, kind };
      } else if (!caption.trim()) {
        throw new Error("Tulis sesuatu dulu.");
      }
      const { error: err } = await supabase.from("portal_stories").insert({
        author_id: me.id,
        media_path: media?.path ?? null,
        media_kind: media?.kind ?? null,
        caption: caption.trim() || null,
        background,
      });
      if (err) {
        if (media) void removeMedia(supabase, [{ kind: media.kind, path: media.path }]);
        throw new Error("Story gagal dibagikan.");
      }
      reset();
      onCreated();
    } catch (e) {
      setBusy(false);
      setError((e as Error).message);
    }
  };

  return (
    <Modal open={open} onClose={close} title="Buat story" size="sm">
      <div className="space-y-4 p-4">
        <div className="grid grid-cols-2 gap-1 rounded-full bg-silver-100 p-1">
          {(
            [
              ["media", "Foto / video", IImage],
              ["text", "Teks", IType],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMode(key)}
              className={`inline-flex items-center justify-center gap-2 rounded-full py-2 text-sm font-semibold transition ${
                mode === key ? "bg-white text-ink-900 shadow-sm" : "text-silver-600"
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>

        {mode === "media" ? (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="relative flex aspect-[9/14] w-full items-center justify-center overflow-hidden rounded-[22px] bg-ink-900 text-white"
          >
            {preview && file?.type.startsWith("video/") ? (
              <video src={preview} className="h-full w-full object-cover" autoPlay muted loop playsInline />
            ) : preview ? (
              <img src={preview} alt="Pratinjau" onError={() => setError(UNREADABLE_PHOTO)} className="h-full w-full object-cover" />
            ) : (
              <span className="flex flex-col items-center gap-3 text-white/80">
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/10">
                  <ICamera className="h-7 w-7" />
                </span>
                <span className="text-sm font-semibold">Pilih foto atau video</span>
                <span className="text-xs text-white/50">Maksimal 50 MB · tampil 24 jam</span>
              </span>
            )}
            {preview && (
              <span className="absolute right-3 bottom-3 rounded-full bg-black/60 px-3 py-1 text-xs font-semibold">Ganti</span>
            )}
          </button>
        ) : (
          <div className={`flex aspect-[9/14] w-full items-center justify-center rounded-[22px] p-6 ${STORY_BACKGROUNDS[background]}`}>
            <textarea
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              maxLength={300}
              rows={5}
              autoFocus
              placeholder="Ketik sesuatu…"
              className="w-full resize-none bg-transparent text-center font-display text-2xl leading-snug font-bold outline-none placeholder:text-current placeholder:opacity-60"
            />
          </div>
        )}

        {mode === "text" ? (
          <div className="flex justify-center gap-2">
            {STORY_BACKGROUNDS.map((bg, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setBackground(i)}
                className={`h-8 w-8 rounded-full ring-offset-2 transition ${bg} ${background === i ? "ring-2 ring-ink-900" : "ring-1 ring-silver-300"}`}
                aria-label={`Latar ${i + 1}`}
              />
            ))}
          </div>
        ) : (
          <input
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            maxLength={300}
            className="input"
            placeholder="Tambahkan keterangan (opsional)"
          />
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button type="button" onClick={publish} disabled={busy} className="btn-accent w-full">
          {busy ? "Membagikan…" : "Bagikan ke story"}
        </button>
        <input
          ref={input}
          type="file"
          accept="image/*,video/*"
          className="hidden"
          onChange={(e) => {
            choose(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
    </Modal>
  );
}
