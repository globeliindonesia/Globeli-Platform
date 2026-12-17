"use client";

import { useRef, useState, type RefObject } from "react";
import { fetchPost, type FeedPost } from "@/lib/portal/feed-shared";
import { Avatar } from "../avatar";
import { EmojiButton } from "../emoji";
import { IClip, IImage, ITag, IX } from "../icons";
import { extractMentions, MentionInput, type MentionInputHandle } from "../mention-input";
import { Modal } from "../modal";
import { PeoplePicker } from "../people-picker";
import { PendingTile } from "../media";
import { usePortal } from "../portal-context";
import { useUploads } from "../use-uploads";

const DOC_ACCEPT =
  ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.rar,.7z,.key,.numbers,.pages,application/pdf,text/plain";

/** "Bagikan sesuatu": text with @mentions, photos, videos, documents and tagged people. */
export function PostComposer({ onPosted }: { onPosted: (post: FeedPost) => void }) {
  const { me, supabase, people, person } = usePortal();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [tagged, setTagged] = useState<string[]>([]);
  const [tagOpen, setTagOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const uploads = useUploads(`feed/${me.id}/`, 10);
  const media = useRef<HTMLInputElement>(null);
  const docs = useRef<HTMLInputElement>(null);
  const input = useRef<MentionInputHandle>(null);
  const firstName = me.name.split(" ")[0];
  const canPost = (body.trim().length > 0 || uploads.attachments.length > 0) && !uploads.uploading && !posting;

  const close = () => {
    uploads.discard();
    setBody("");
    setTagged([]);
    setError(null);
    setOpen(false);
  };

  const submit = async () => {
    if (!canPost) return;
    setPosting(true);
    setError(null);
    const { data, error: err } = await supabase
      .from("portal_posts")
      .insert({
        author_id: me.id,
        body: body.trim(),
        attachments: uploads.attachments,
        mentions: extractMentions(body, people),
        tagged,
      })
      .select("id")
      .single();
    if (err || !data) {
      setPosting(false);
      setError("Gagal memposting. Coba lagi.");
      return;
    }
    const post = await fetchPost(supabase, data.id);
    uploads.reset();
    setBody("");
    setTagged([]);
    setPosting(false);
    setOpen(false);
    if (post) onPosted(post);
  };

  const pick = (ref: RefObject<HTMLInputElement | null>) => {
    setOpen(true);
    requestAnimationFrame(() => ref.current?.click());
  };

  return (
    <section className="card-float rounded-[24px] p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <Avatar person={me} size="md" />
        {!open ? (
          <button
            type="button"
            onClick={() => {
              setOpen(true);
              requestAnimationFrame(() => input.current?.focus());
            }}
            className="h-11 flex-1 rounded-full bg-silver-100 px-5 text-left text-[15px] text-silver-600 transition hover:bg-silver-200"
          >
            Bagikan sesuatu, {firstName}…
          </button>
        ) : (
          <div className="min-w-0 flex-1">
            <MentionInput
              ref={input}
              value={body}
              onChange={setBody}
              placeholder={`Apa yang ingin Anda bagikan, ${firstName}? Ketik @ untuk menyebut rekan.`}
              minRows={3}
              maxLength={5000}
              maxHeight={360}
              autoFocus
              onPasteFiles={(files) => uploads.add(files)}
              className="pt-2"
            />
            {tagged.length > 0 && (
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
          </div>
        )}
      </div>

      {open && uploads.items.length > 0 && (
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
        <button
          type="button"
          onClick={() => pick(media)}
          className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-ink-800 transition hover:bg-silver-100"
        >
          <IImage className="h-5 w-5 text-emerald-600" />
          Foto/Video
        </button>
        <button
          type="button"
          onClick={() => pick(docs)}
          className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-ink-800 transition hover:bg-silver-100"
        >
          <IClip className="h-5 w-5 text-sky-600" />
          Dokumen
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setTagOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-ink-800 transition hover:bg-silver-100"
        >
          <ITag className="h-5 w-5 text-brand-600" />
          Tandai
        </button>
        {open && (
          <>
            <EmojiButton onPick={(e) => input.current?.insert(e)} />
            <span className="ml-auto flex items-center gap-2">
              <button type="button" onClick={close} className="rounded-full px-4 py-2 text-sm font-semibold text-silver-600 hover:bg-silver-100">
                Batal
              </button>
              <button type="button" onClick={submit} disabled={!canPost} className="btn-accent">
                {posting ? "Memposting…" : uploads.uploading ? "Mengunggah…" : "Posting"}
              </button>
            </span>
          </>
        )}
      </div>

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
        title="Tandai rekan"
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
