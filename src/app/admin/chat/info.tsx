"use client";

/* eslint-disable @next/next/no-img-element -- thumbnails come from signed Storage URLs and GIPHY */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/portal/avatar";
import { ICrown, ILogout, IMail, IPen, IPlay, IPlus, IUser, IX } from "@/components/portal/icons";
import { FileChip, Lightbox, parseAttachments, useMediaUrl, type Attachment } from "@/components/portal/media";
import { Modal } from "@/components/portal/modal";
import { PeoplePicker } from "@/components/portal/people-picker";
import { usePortal } from "@/components/portal/portal-context";
import { LastActive } from "@/components/portal/presence";
import { ColleagueTime, useTimeZone } from "@/components/portal/time";
import { formatDate, portalError, type PortalPerson } from "@/lib/portal/shared";
import { GroupAvatar } from "./group-avatar";
import type { ChatConversation, ChatMember } from "./thread";

function Thumb({ item, onOpen }: { item: Attachment; onOpen: () => void }) {
  const src = useMediaUrl(item);
  return (
    <button type="button" onClick={onOpen} className="relative aspect-square overflow-hidden rounded-xl bg-silver-100">
      {src &&
        (item.kind === "video" ? (
          <>
            <video src={src} muted preload="metadata" className="h-full w-full object-cover" />
            <span className="absolute inset-0 flex items-center justify-center bg-black/25 text-white">
              <IPlay className="h-6 w-6" />
            </span>
          </>
        ) : (
          <img src={src} alt={item.name ?? ""} loading="lazy" className="h-full w-full object-cover" />
        ))}
    </button>
  );
}

function SharedMedia({ conversationId, open }: { conversationId: string; open: boolean }) {
  const { supabase } = usePortal();
  const [items, setItems] = useState<Attachment[] | null>(null);
  const [tab, setTab] = useState<"media" | "file">("media");
  const [viewer, setViewer] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void (async () => {
      const { data } = await supabase
        .from("portal_messages")
        .select("attachments, created_at")
        .eq("conversation_id", conversationId)
        .is("deleted_at", null)
        .neq("attachments", "[]")
        .order("created_at", { ascending: false })
        .limit(80);
      if (!cancelled) setItems((data ?? []).flatMap((m) => parseAttachments(m.attachments)));
    })();
    return () => {
      cancelled = true;
    };
  }, [open, supabase, conversationId]);

  const media = (items ?? []).filter((a) => a.kind !== "file");
  const files = (items ?? []).filter((a) => a.kind === "file");

  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-silver-500">Media & dokumen</h3>
        <div className="flex gap-1 rounded-full bg-silver-100 p-0.5 text-xs font-semibold">
          {(
            [
              ["media", `Media ${media.length}`],
              ["file", `Dokumen ${files.length}`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-full px-3 py-1 transition ${tab === key ? "bg-white text-ink-900 shadow-sm" : "text-silver-600"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {items === null ? (
        <div className="grid grid-cols-4 gap-1.5">
          {Array.from({ length: 4 }, (_, i) => (
            <span key={i} className="aspect-square animate-pulse rounded-xl bg-silver-100" />
          ))}
        </div>
      ) : tab === "media" ? (
        media.length ? (
          <div className="grid grid-cols-4 gap-1.5">
            {media.slice(0, 24).map((a, i) => (
              <Thumb
                key={`${a.path ?? a.url}-${i}`}
                item={a}
                onOpen={() => setViewer(i)}
              />
            ))}
          </div>
        ) : (
          <p className="rounded-2xl bg-silver-50 px-4 py-6 text-center text-sm text-silver-500">Belum ada foto atau video.</p>
        )
      ) : files.length ? (
        <div className="space-y-2">
          {files.slice(0, 30).map((a, i) => (
            <FileChip key={`${a.path}-${i}`} item={a} />
          ))}
        </div>
      ) : (
        <p className="rounded-2xl bg-silver-50 px-4 py-6 text-center text-sm text-silver-500">Belum ada dokumen.</p>
      )}
      {viewer !== null && <Lightbox items={media.slice(0, 24)} start={viewer} onClose={() => setViewer(null)} />}
    </section>
  );
}

function MemberRow({
  member,
  p,
  isMe,
  canManage,
  busy,
  onAdmin,
  onRemove,
}: {
  member: ChatMember;
  p: PortalPerson | null;
  isMe: boolean;
  canManage: boolean;
  busy: boolean;
  onAdmin: () => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <li className="rounded-2xl px-2 py-1.5 hover:bg-silver-50">
      <div className="flex items-center gap-3">
        <Link href={p ? `/admin/people/${p.id}` : "#"} className="flex min-w-0 flex-1 items-center gap-3">
          <Avatar person={p} size="md" showOnline />
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-sm font-semibold text-ink-900">
              {p?.name ?? "Akun dihapus"}
              {isMe && <span className="font-normal text-silver-500"> (Anda)</span>}
            </span>
            <span className="block truncate text-xs text-silver-500">{p?.position ?? "Pegawai"}</span>
          </span>
        </Link>
        {member.role === "admin" && (
          <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-[10.5px] font-bold text-brand-700">
            <ICrown className="h-3 w-3" />
            Admin
          </span>
        )}
        {canManage && !isMe && (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="rounded-full px-2 py-1 text-xs font-semibold text-silver-600 hover:bg-silver-200 hover:text-ink-900"
          >
            {open ? "Tutup" : "Atur"}
          </button>
        )}
      </div>
      {open && (
        <div className="mt-2 ml-[52px] flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={onAdmin} className="btn-secondary h-8 px-3 text-xs">
            <ICrown className="h-3.5 w-3.5" />
            {member.role === "admin" ? "Cabut admin" : "Jadikan admin"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onRemove}
            className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-red-600 ring-1 ring-red-200 hover:bg-red-50"
          >
            <IX className="h-3.5 w-3.5" />
            Keluarkan
          </button>
        </div>
      )}
    </li>
  );
}

/** Chat details: the other person, or the group with its members, admin tools and shared files. */
export function ChatInfo({
  open,
  onClose,
  conversation,
  members,
  other,
  myRole,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  conversation: ChatConversation;
  members: ChatMember[];
  other: PortalPerson | null;
  myRole: string | undefined;
  onChanged: () => void;
}) {
  const { supabase, me, person } = usePortal();
  const tz = useTimeZone();
  const router = useRouter();
  const [renaming, setRenaming] = useState(false);
  const [title, setTitle] = useState(conversation.title ?? "");
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const isGroup = conversation.kind === "group";
  const isAdmin = myRole === "admin";

  const run = async (fn: () => PromiseLike<{ error: { message?: string } | null }>, after?: () => void) => {
    setBusy(true);
    setError(null);
    const { error: err } = await fn();
    setBusy(false);
    if (err) return setError(portalError(err));
    after?.();
    onChanged();
  };

  const sorted = [...members].sort((a, b) => {
    if (a.user_id === me.id) return -1;
    if (b.user_id === me.id) return 1;
    if (a.role !== b.role) return a.role === "admin" ? -1 : 1;
    return (person(a.user_id)?.name ?? "").localeCompare(person(b.user_id)?.name ?? "");
  });

  return (
    <Modal open={open} onClose={onClose} title={isGroup ? "Info grup" : "Info kontak"} size="md">
      <div className="space-y-6 p-5">
        {error && <p className="rounded-2xl bg-red-50 px-4 py-2.5 text-sm text-red-700">{error}</p>}

        {isGroup ? (
          <div className="flex flex-col items-center text-center">
            <GroupAvatar title={conversation.title ?? "Grup"} size="xl" />
            {renaming ? (
              <form
                className="mt-4 flex w-full max-w-sm gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(
                    () => supabase.rpc("portal_rename_group", { p_conversation: conversation.id, p_title: title.trim() }),
                    () => setRenaming(false),
                  );
                }}
              >
                <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} className="input" autoFocus />
                <button type="submit" disabled={busy || !title.trim()} className="btn-primary shrink-0">
                  Simpan
                </button>
              </form>
            ) : (
              <p className="mt-3 flex items-center gap-2 text-xl font-bold text-ink-900">
                {conversation.title}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setTitle(conversation.title ?? "");
                      setRenaming(true);
                    }}
                    className="rounded-full p-1.5 text-silver-500 hover:bg-silver-100 hover:text-ink-900"
                    aria-label="Ganti nama grup"
                  >
                    <IPen className="h-4 w-4" />
                  </button>
                )}
              </p>
            )}
            <p className="mt-1 text-sm text-silver-600">
              Grup · {members.length} anggota · dibuat {formatDate(conversation.created_at, { dateStyle: "medium" }, tz)}
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center text-center">
            <Avatar person={other} size="xl" showOnline />
            <p className="mt-3 text-xl font-bold text-ink-900">{other?.name ?? "Akun dihapus"}</p>
            <p className="text-sm text-silver-600">{other?.position ?? ""}</p>
            {other && (
              <p className="mt-1 text-xs text-silver-500">
                <LastActive id={other.id} lastSeen={other.lastSeen} />
              </p>
            )}
            {other?.timeZone && (
              <p className="mt-1.5 rounded-full bg-silver-100 px-3 py-1 text-xs text-ink-800">
                Waktu setempat: <ColleagueTime tz={other.timeZone} compact />
              </p>
            )}
            {other && (
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Link href={`/admin/people/${other.id}`} className="btn-primary">
                  <IUser className="h-4 w-4" />
                  Lihat profil
                </Link>
                {other.email && (
                  <a href={`mailto:${other.email}`} className="btn-secondary">
                    <IMail className="h-4 w-4" />
                    Email
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        {isGroup && (
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-silver-500">Anggota · {members.length}</h3>
              {isAdmin && !adding && (
                <button type="button" onClick={() => setAdding(true)} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:text-brand-600">
                  <IPlus className="h-4 w-4" />
                  Tambah
                </button>
              )}
            </div>
            {adding && (
              <div className="mb-4 space-y-3 rounded-[20px] bg-silver-50 p-3">
                <PeoplePicker selected={picked} onChange={setPicked} exclude={members.map((m) => m.user_id)} height="h-56" />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setAdding(false);
                      setPicked([]);
                    }}
                    className="btn-secondary"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={busy || picked.length === 0}
                    onClick={() =>
                      void run(
                        () => supabase.rpc("portal_add_group_members", { p_conversation: conversation.id, p_members: picked }),
                        () => {
                          setAdding(false);
                          setPicked([]);
                        },
                      )
                    }
                    className="btn-primary"
                  >
                    Tambahkan{picked.length ? ` (${picked.length})` : ""}
                  </button>
                </div>
              </div>
            )}
            <ul className="space-y-0.5">
              {sorted.map((m) => (
                <MemberRow
                  key={m.user_id}
                  member={m}
                  p={person(m.user_id)}
                  isMe={m.user_id === me.id}
                  canManage={isAdmin}
                  busy={busy}
                  onAdmin={() =>
                    void run(() =>
                      supabase.rpc("portal_set_group_admin", { p_conversation: conversation.id, p_user: m.user_id, p_admin: m.role !== "admin" }),
                    )
                  }
                  onRemove={() => void run(() => supabase.rpc("portal_remove_group_member", { p_conversation: conversation.id, p_user: m.user_id }))}
                />
              ))}
            </ul>
          </section>
        )}

        <SharedMedia conversationId={conversation.id} open={open} />

        {isGroup && myRole && (
          <section className="border-t border-silver-100 pt-5">
            {leaving ? (
              <div className="rounded-[20px] bg-red-50 p-4">
                <p className="text-sm font-semibold text-red-800">Keluar dari grup ini?</p>
                <p className="mt-1 text-sm text-red-700">
                  Anda tidak akan menerima pesan baru. {isAdmin && members.filter((m) => m.role === "admin").length === 1 ? "Anggota terlama akan menjadi admin." : ""}
                </p>
                <div className="mt-3 flex gap-2">
                  <button type="button" onClick={() => setLeaving(false)} className="btn-secondary">
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void run(
                        () => supabase.rpc("portal_remove_group_member", { p_conversation: conversation.id, p_user: me.id }),
                        () => {
                          onClose();
                          router.push("/admin/chat");
                        },
                      )
                    }
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-red-600 px-5 text-sm font-semibold text-white hover:bg-red-700"
                  >
                    <ILogout className="h-4 w-4" />
                    Keluar grup
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setLeaving(true)}
                className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50"
              >
                <ILogout className="h-4 w-4" />
                Keluar dari grup
              </button>
            )}
          </section>
        )}
      </div>
    </Modal>
  );
}
