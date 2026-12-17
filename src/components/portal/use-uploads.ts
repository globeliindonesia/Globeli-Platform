"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MAX_UPLOAD_BYTES, formatBytes } from "@/lib/portal/shared";
import { kindOf, removeMedia, uploadMedia, type Attachment } from "./media";
import { usePortal } from "./portal-context";

export type PendingUpload = {
  id: string;
  name: string;
  size: number;
  kind: Attachment["kind"];
  preview: string | null;
  status: "uploading" | "done" | "error";
  error?: string;
  attachment?: Attachment;
};

/**
 * Files for a post, comment or message: each one uploads as soon as it is picked (previews show progress), so
 * sending is instant. `discard` removes uploaded files that were never sent.
 */
export function useUploads(prefix: string | null, max: number) {
  const { supabase } = usePortal();
  const [items, setItems] = useState<PendingUpload[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const count = useRef(0);
  useEffect(() => {
    count.current = items.length;
  }, [items.length]);

  const update = (id: string, patch: Partial<PendingUpload>) =>
    setItems((list) => list.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  const add = useCallback(
    (files: File[] | FileList, kindOverride?: Attachment["kind"]) => {
      if (!prefix) return;
      setNotice(null);
      const room = max - count.current;
      const list = [...files];
      if (list.length > room) setNotice(`Maksimal ${max} lampiran.`);
      for (const file of list.slice(0, Math.max(0, room))) {
        if (file.size > MAX_UPLOAD_BYTES) {
          setNotice(`${file.name} lebih dari ${formatBytes(MAX_UPLOAD_BYTES)}.`);
          continue;
        }
        const kind = kindOverride ?? kindOf(file);
        const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        const preview = kind === "file" ? null : URL.createObjectURL(file);
        count.current++;
        setItems((l) => [...l, { id, name: file.name, size: file.size, kind, preview, status: "uploading" }]);
        uploadMedia(supabase, prefix, file, kind)
          .then((attachment) => update(id, { status: "done", attachment }))
          .catch((e: Error) => update(id, { status: "error", error: e.message }));
      }
    },
    [prefix, max, supabase],
  );

  /** A GIF from GIPHY (nothing to upload). */
  const addReady = useCallback(
    (attachment: Attachment) => {
      if (count.current >= max) return setNotice(`Maksimal ${max} lampiran.`);
      const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      count.current++;
      setItems((l) => [
        ...l,
        { id, name: attachment.name ?? "GIF", size: 0, kind: attachment.kind, preview: attachment.url ?? null, status: "done", attachment },
      ]);
    },
    [max],
  );

  const remove = useCallback(
    (id: string) => {
      setItems((list) => {
        const item = list.find((x) => x.id === id);
        if (item?.attachment?.path) void removeMedia(supabase, [item.attachment]);
        if (item?.preview?.startsWith("blob:")) URL.revokeObjectURL(item.preview);
        return list.filter((x) => x.id !== id);
      });
    },
    [supabase],
  );

  /** After sending: forget the list (files now belong to the post / message). */
  const reset = useCallback(() => {
    setItems([]);
    setNotice(null);
  }, []);

  /** Cancel: delete what was uploaded. */
  const discard = useCallback(() => {
    setItems((list) => {
      void removeMedia(
        supabase,
        list.map((x) => x.attachment).filter((a): a is Attachment => Boolean(a)),
      );
      return [];
    });
    setNotice(null);
  }, [supabase]);

  return {
    items,
    notice,
    add,
    addReady,
    remove,
    reset,
    discard,
    uploading: items.some((x) => x.status === "uploading"),
    failed: items.some((x) => x.status === "error"),
    attachments: items.filter((x) => x.status === "done" && x.attachment).map((x) => x.attachment!),
  };
}
