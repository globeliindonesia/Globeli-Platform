"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { fetchPost, type FeedPost } from "@/lib/portal/feed-shared";
import { portalError } from "@/lib/portal/shared";
import {
  BACKGROUND_MAX_CHARS,
  KUDOS_BADGES,
  KUDOS_ORDER,
  POLL_DURATIONS,
  POST_BACKGROUNDS,
  type KudosBadge,
} from "@/lib/portal/social";
import { Avatar } from "../avatar";
import { EmojiButton } from "../emoji";
import { IAward, IClip, IImage, IMegaphone, IPalette, IPen, IPlus, IPoll, ITag, IX } from "../icons";
import { extractMentions, MentionInput, type MentionInputHandle } from "../mention-input";
import { Modal } from "../modal";
import { PeoplePicker } from "../people-picker";
import { PendingTile } from "../media";
import { usePortal } from "../portal-context";
import { useUploads } from "../use-uploads";

const DOC_ACCEPT =
  ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.rar,.7z,.key,.numbers,.pages,application/pdf,text/plain";

export type ComposeMode = "post" | "poll" | "kudos" | "announcement";

/** Opens the composer from anywhere on Beranda (hero shortcuts). */
export const COMPOSE_EVENT = "portal:compose";

export function openComposer(mode: ComposeMode) {
  window.dispatchEvent(new CustomEvent(COMPOSE_EVENT, { detail: mode }));
}

const MODES: { key: ComposeMode; label: string; icon: typeof IPen; owner?: boolean }[] = [
  { key: "post", label: "Postingan", icon: IPen },
  { key: "poll", label: "Polling", icon: IPoll },
  { key: "kudos", label: "Apresiasi", icon: IAward },
  { key: "announcement", label: "Pengumuman", icon: IMegaphone, owner: true },
];

const PLACEHOLDER: Record<ComposeMode, (name: string) => string> = {
  post: (n) => `Apa yang ingin Anda bagikan, ${n}? Ketik @ untuk menyebut rekan, # untuk tagar.`,
  poll: () => "Tulis pertanyaan polling…",
  kudos: () => "Ceritakan kenapa rekan ini layak diapresiasi…",
  announcement: () => "Tulis pengumuman untuk semua pegawai…",
};

/**
 * "Bagikan sesuatu": text with @mentions and #tags, photos, videos, documents, tagged people, text backgrounds;
 * polls, kudos (appreciation with a badge) and announcements (pimpinan only, everyone is notified).
 */
export function PostComposer({ onPosted }: { onPosted: (post: FeedPost) => void }) {
  const { me, supabase, people, person } = usePortal();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<ComposeMode>("post");
  const [body, setBody] = useState("");
  const [tagged, setTagged] = useState<string[]>([]);
  const [tagOpen, setTagOpen] = useState(false);
  const [background, setBackground] = useState<number | null>(null);
  const [palette, setPalette] = useState(false);
  const [options, setOptions] = useState<string[]>(["", ""]);
  const [multiple, setMultiple] = useState(false);
  const [duration, setDuration] = useState<number | null>(24);
  const [badge, setBadge] = useState<KudosBadge>("teamwork");
  const [error, setError] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const uploads = useUploads(`feed/${me.id}/`, 10);
  const media = useRef<HTMLInputElement>(null);
  const docs = useRef<HTMLInputElement>(null);
  const input = useRef<MentionInputHandle>(null);
  const root = useRef<HTMLElement>(null);
  const firstName = me.name.split(" ")[0];

  const withMedia = mode === "post" || mode === "announcement" || mode === "kudos";
  const bgAllowed = (mode === "post" || mode === "announcement") && uploads.items.length === 0 && body.length <= BACKGROUND_MAX_CHARS;
  const activeBg = bgAllowed ? background : null;
  const cleanOptions = options.map((o) => o.trim()).filter(Boolean);
  const ready =
    mode === "poll"
      ? body.trim().length > 0 && cleanOptions.length >= 2 && new Set(cleanOptions.map((o) => o.toLowerCase())).size === cleanOptions.length
      : mode === "kudos"
        ? tagged.length > 0 && (body.trim().length > 0 || uploads.attachments.length > 0)
        : body.trim().length > 0 || uploads.attachments.length > 0;
  const canPost = ready && !uploads.uploading && !posting;

  useEffect(() => {
    const onCompose = (e: Event) => {
      const next = (e as CustomEvent<ComposeMode>).detail;
      if (next === "announcement" && !me.isOwner) return;
      setMode(next);
      setOpen(true);
      root.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      requestAnimationFrame(() => input.current?.focus());
    };
    window.addEventListener(COMPOSE_EVENT, onCompose);
    return () => window.removeEventListener(COMPOSE_EVENT, onCompose);
  }, [me.isOwner]);

  const close = () => {
    uploads.discard();
    setBody("");
    setTagged([]);
    setBackground(null);
    setOptions(["", ""]);
    setMultiple(false);
    setError(null);
    setMode("post");
    setOpen(false);
  };

  const submit = async () => {
    if (!canPost) return;
    setPosting(true);
    setError(null);
    const extra =
      mode === "poll"
        ? {
            options: cleanOptions,
            multiple,
            closes_at: duration ? new Date(new Date().getTime() + duration * 3_600_000).toISOString() : null,
          }
        : mode === "kudos"
          ? { badge }
          : {};
    const { data, error: err } = await supabase
      .from("portal_posts")
      .insert({
        author_id: me.id,
        kind: mode,
        body: body.trim(),
        attachments: mode === "poll" ? [] : uploads.attachments,
        extra,
        background: activeBg,
        mentions: extractMentions(body, people),
        tagged,
      })
      .select("id")
      .single();
    if (err || !data) {
      setPosting(false);
      setError(portalError(err, "Gagal memposting. Coba lagi."));
      return;
    }
    const post = await fetchPost(supabase, data.id);
    uploads.reset();
    setPosting(false);
    close();
    if (post) onPosted(post);
  };

  const pick = (ref: RefObject<HTMLInputElement | null>) => {
    setOpen(true);
    requestAnimationFrame(() => ref.current?.click());
  };

  const start = (next: ComposeMode) => {
    setMode(next);
    setOpen(true);
    requestAnimationFrame(() => input.current?.focus());
  };

  const toolButton = "inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-ink-800 transition hover:bg-silver-100";

  return (
    <section ref={root} className="card-float relative overflow-hidden rounded-[24px] p-4 sm:p-5">
      {open && mode === "announcement" && <div className="bg-brand-gradient absolute inset-x-0 top-0 h-1" />}
      {open && (
        <div className="-mx-1 mb-3 flex gap-1 overflow-x-auto pb-1" role="tablist" aria-label="Jenis postingan">
          {MODES.filter((m) => !m.owner || me.isOwner).map((m) => {
            const Icon = m.icon;
            const active = mode === m.key;
            return (
              <button
                key={m.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMode(m.key)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition ${
                  active ? "bg-ink-900 text-white shadow-[0_8px_20px_-10px_rgba(22,22,23,0.8)]" : "text-silver-600 hover:bg-silver-100 hover:text-ink-900"
                }`}
              >
                <Icon className="h-4 w-4" />
                {m.label}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex items-start gap-3">
        <Avatar person={me} size="md" />
        {!open ? (
          <button
            type="button"
            onClick={() => start("post")}
            className="h-11 flex-1 rounded-full bg-silver-100 px-5 text-left text-[15px] text-silver-600 transition hover:bg-silver-200"
          >
            Bagikan sesuatu, {firstName}…
          </button>
        ) : (
          <div className="min-w-0 flex-1">
            {mode === "kudos" && (
              <div className="mb-3 space-y-3">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {KUDOS_ORDER.map((key) => {
                    const b = KUDOS_BADGES[key];
                    const active = badge === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setBadge(key)}
                        aria-pressed={active}
                        className={`relative flex items-center gap-2 overflow-hidden rounded-2xl px-3 py-2.5 text-left text-[13px] font-semibold transition ${
                          active ? "text-white shadow-lg ring-2 ring-white" : "bg-silver-100 text-ink-800 hover:bg-silver-200"
                        }`}
                      >
                        {active && <span className={`absolute inset-0 bg-gradient-to-br ${b.tone}`} />}
                        <span className="relative text-lg">{b.emoji}</span>
                        <span className="relative leading-tight">{b.label}</span>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => setTagOpen(true)}
                  className={`flex w-full items-center gap-2 rounded-2xl border-2 border-dashed px-3 py-2.5 text-left text-sm transition ${
                    tagged.length ? "border-brand-200 bg-brand-50/50 text-ink-900" : "border-silver-300 text-silver-600 hover:border-brand-300"
                  }`}
                >
                  <IAward className="h-5 w-5 shrink-0 text-brand-600" />
                  {tagged.length ? (
                    <span>
                      Untuk <strong className="font-semibold">{tagged.map((id) => person(id)?.name ?? "?").join(", ")}</strong>
                    </span>
                  ) : (
                    "Pilih rekan yang diapresiasi"
                  )}
                </button>
              </div>
            )}

            <div
              className={
                activeBg
                  ? `flex min-h-[200px] items-center rounded-2xl px-5 py-6 text-center transition ${POST_BACKGROUNDS[activeBg]}`
                  : ""
              }
            >
              <MentionInput
                ref={input}
                value={body}
                onChange={setBody}
                placeholder={PLACEHOLDER[mode](firstName)}
                minRows={mode === "poll" ? 2 : 3}
                maxLength={mode === "poll" ? 500 : 5000}
                maxHeight={360}
                autoFocus
                onPasteFiles={withMedia ? (files) => uploads.add(files) : undefined}
                className={activeBg ? "text-center text-xl! font-bold text-inherit! placeholder:text-current/60!" : "pt-2"}
              />
            </div>

            {mode === "poll" && (
              <div className="mt-3 space-y-2">
                {options.map((opt, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-silver-100 text-xs font-bold text-silver-600">
                      {i + 1}
                    </span>
                    <input
                      value={opt}
                      onChange={(e) => setOptions(options.map((o, j) => (j === i ? e.target.value : o)))}
                      maxLength={80}
                      placeholder={`Pilihan ${i + 1}`}
                      className="input py-2"
                      aria-label={`Pilihan ${i + 1}`}
                    />
                    {options.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setOptions(options.filter((_, j) => j !== i))}
                        className="rounded-full p-1.5 text-silver-500 hover:bg-silver-100 hover:text-ink-900"
                        aria-label="Hapus pilihan"
                      >
                        <IX className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {options.length < 6 && (
                    <button type="button" onClick={() => setOptions([...options, ""])} className={toolButton}>
                      <IPlus className="h-4 w-4 text-brand-600" />
                      Tambah pilihan
                    </button>
                  )}
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-full px-3 py-2 text-sm text-ink-800 hover:bg-silver-100">
                    <input type="checkbox" checked={multiple} onChange={(e) => setMultiple(e.target.checked)} className="h-4 w-4 accent-[#FF7401]" />
                    Boleh pilih lebih dari satu
                  </label>
                  <label className="ml-auto inline-flex items-center gap-2 text-sm text-silver-600">
                    Durasi
                    <select
                      value={duration ?? ""}
                      onChange={(e) => setDuration(e.target.value ? Number(e.target.value) : null)}
                      className="rounded-full border border-silver-200 bg-white px-3 py-1.5 text-sm text-ink-900"
                    >
                      {POLL_DURATIONS.map((d) => (
                        <option key={d.label} value={d.hours ?? ""}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            )}

            {mode !== "kudos" && tagged.length > 0 && (
              <p className="mt-2 flex flex-wrap items-center gap-1.5 text-sm text-silver-600">
                <ITag className="h-4 w-4 text-brand-600" />
                bersama
                {tagged.map((id) => (
                  <span key={id} className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700">
                    {person(id)?.name ?? "?"}
                    <button type="button" onClick={() => setTagged(tagged.filter((x) => x !== id))} aria-label="Hapus tanda">
                      <IX className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </p>
            )}

            {palette && bgAllowed && (
              <div className="mt-3 flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Latar teks">
                <button
                  type="button"
                  onClick={() => setBackground(null)}
                  aria-label="Tanpa latar"
                  className={`h-8 w-8 rounded-full border-2 bg-white ${background === null ? "border-ink-900" : "border-silver-300"}`}
                />
                {Object.entries(POST_BACKGROUNDS).map(([key, cls]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setBackground(Number(key))}
                    aria-label={`Latar ${key}`}
                    className={`h-8 w-8 rounded-full ring-offset-2 transition hover:scale-110 ${cls} ${background === Number(key) ? "ring-2 ring-ink-900" : ""}`}
                  />
                ))}
              </div>
            )}
            {background !== null && !bgAllowed && (mode === "post" || mode === "announcement") && (
              <p className="mt-2 text-xs text-silver-500">Latar warna hanya untuk teks pendek (maks. {BACKGROUND_MAX_CHARS} karakter) tanpa lampiran.</p>
            )}
          </div>
        )}
      </div>

      {open && withMedia && uploads.items.length > 0 && (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1 pl-[52px]">
          {uploads.items.map((u) => (
            <PendingTile
              key={u.id}
              file={u}
              preview={u.preview}
              busy={u.status === "uploading"}
              error={u.error}
              onRemove={() => uploads.remove(u.id)}
            />
          ))}
        </div>
      )}
      {(uploads.notice || error || uploads.failed) && (
        <p className="mt-2 pl-[52px] text-sm text-red-600">
          {error ?? uploads.notice ?? "Ada file yang gagal diunggah. Hapus lalu coba lagi."}
        </p>
      )}

      <div className={`mt-3 flex flex-wrap items-center gap-1 border-t border-silver-100 pt-3 ${open ? "" : "sm:pl-[52px]"}`}>
        {!open ? (
          <>
            <button type="button" onClick={() => pick(media)} className={toolButton}>
              <IImage className="h-5 w-5 text-emerald-600" />
              Foto/Video
            </button>
            <button type="button" onClick={() => start("poll")} className={toolButton}>
              <IPoll className="h-5 w-5 text-sky-600" />
              Polling
            </button>
            <button type="button" onClick={() => start("kudos")} className={toolButton}>
              <IAward className="h-5 w-5 text-fuchsia-600" />
              Apresiasi
            </button>
            {me.isOwner && (
              <button type="button" onClick={() => start("announcement")} className={toolButton}>
                <IMegaphone className="h-5 w-5 text-brand-600" />
                <span className="hidden sm:inline">Pengumuman</span>
              </button>
            )}
          </>
        ) : (
          <>
            {withMedia && (
              <>
                <button type="button" onClick={() => pick(media)} className={toolButton} aria-label="Foto atau video">
                  <IImage className="h-5 w-5 text-emerald-600" />
                  <span className="hidden sm:inline">Foto/Video</span>
                </button>
                <button type="button" onClick={() => pick(docs)} className={toolButton} aria-label="Dokumen">
                  <IClip className="h-5 w-5 text-sky-600" />
                  <span className="hidden sm:inline">Dokumen</span>
                </button>
              </>
            )}
            {mode !== "kudos" && (
              <button type="button" onClick={() => setTagOpen(true)} className={toolButton} aria-label="Tandai rekan">
                <ITag className="h-5 w-5 text-brand-600" />
                <span className="hidden sm:inline">Tandai</span>
              </button>
            )}
            {(mode === "post" || mode === "announcement") && (
              <button
                type="button"
                onClick={() => setPalette((p) => !p)}
                disabled={!bgAllowed}
                className={`${toolButton} disabled:opacity-40`}
                aria-label="Latar warna"
                aria-pressed={palette}
              >
                <IPalette className="h-5 w-5 text-violet-600" />
                <span className="hidden sm:inline">Latar</span>
              </button>
            )}
            <EmojiButton onPick={(e) => input.current?.insert(e)} />
            <span className="ml-auto flex items-center gap-2">
              <button type="button" onClick={close} className="rounded-full px-4 py-2 text-sm font-semibold text-silver-600 hover:bg-silver-100">
                Batal
              </button>
              <button type="button" onClick={submit} disabled={!canPost} className="btn-accent">
                {posting
                  ? "Memposting…"
                  : uploads.uploading
                    ? "Mengunggah…"
                    : mode === "announcement"
                      ? "Umumkan"
                      : mode === "kudos"
                        ? "Kirim apresiasi"
                        : "Posting"}
              </button>
            </span>
          </>
        )}
      </div>
      {open && mode === "announcement" && (
        <p className="mt-2 text-xs text-silver-500">Semua pegawai aktif akan menerima notifikasi pengumuman ini.</p>
      )}

      <input
        ref={media}
        type="file"
        accept="image/*,video/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) uploads.add(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={docs}
        type="file"
        accept={DOC_ACCEPT}
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) uploads.add(e.target.files, "file");
          e.target.value = "";
        }}
      />

      <Modal
        open={tagOpen}
        onClose={() => setTagOpen(false)}
        title={mode === "kudos" ? "Apresiasi untuk" : "Tandai rekan"}
        footer={
          <button type="button" onClick={() => setTagOpen(false)} className="btn-primary w-full">
            Selesai{tagged.length ? ` (${tagged.length})` : ""}
          </button>
        }
      >
        <div className="p-4">
          <PeoplePicker selected={tagged} onChange={setTagged} />
        </div>
      </Modal>
    </section>
  );
}
