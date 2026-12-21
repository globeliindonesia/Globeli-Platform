"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ICalendar, ICheck, IClip, IPen, ITrash } from "@/components/portal/icons";
import { PendingTile } from "@/components/portal/media";
import { Modal } from "@/components/portal/modal";
import { usePortal } from "@/components/portal/portal-context";
import { useUploads } from "@/components/portal/use-uploads";
import { LEAVE_KIND, LEAVE_KINDS, SCHEDULE_ZONES, WEEKDAYS, daysInclusive, workError, type LeaveKind } from "@/lib/portal/work";

type Day = { weekday: number; start: string; end: string };

/** Supervisor: the member's weekly hours (one block per weekday) and their time zone. */
export function ScheduleEditor({
  userId,
  name,
  zone,
  days,
  others = [],
}: {
  userId: string;
  name: string;
  zone: string;
  days: Day[];
  /** Other members this supervisor schedules: the same hours can be applied to them in one go. */
  others?: { id: string; name: string }[];
}) {
  const { supabase } = usePortal();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [tz, setTz] = useState(zone);
  const [rows, setRows] = useState(() =>
    WEEKDAYS.map((w) => {
      const d = days.find((x) => x.weekday === w.day);
      return { weekday: w.day, on: Boolean(d), start: d?.start ?? "09:00", end: d?.end ?? "17:00" };
    }),
  );
  const [also, setAlso] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (day: number, patch: Partial<(typeof rows)[number]>) => setRows((r) => r.map((x) => (x.weekday === day ? { ...x, ...patch } : x)));
  const zones = SCHEDULE_ZONES.some((z) => z.tz === tz) ? SCHEDULE_ZONES : [{ tz, label: tz }, ...SCHEDULE_ZONES];

  const save = async () => {
    const active = rows.filter((r) => r.on);
    if (active.some((r) => r.end <= r.start)) return setError("Jam selesai harus setelah jam mulai.");
    setBusy(true);
    setError(null);
    const payload = active.map((r) => ({ weekday: r.weekday, start: r.start, end: r.end }));
    const failed: string[] = [];
    let firstError: string | null = null;
    for (const id of [userId, ...also]) {
      const { error: err } = await supabase.rpc("portal_schedule_save", { p_user: id, p_zone: tz, p_days: payload });
      if (err) {
        failed.push(id === userId ? name : (others.find((o) => o.id === id)?.name ?? "Pegawai"));
        firstError ??= workError(err);
      }
    }
    setBusy(false);
    router.refresh();
    if (failed.length) return setError(`Gagal untuk ${failed.join(", ")}: ${firstError}`);
    setAlso([]);
    setOpen(false);
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1 rounded-full bg-ink-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-ink-800">
        <IPen className="h-3.5 w-3.5" />
        Atur jadwal
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Jadwal kerja · ${name}`}
        footer={
          <div className="flex items-center justify-between gap-3">
            {error ? <p className="text-xs font-medium text-red-600">{error}</p> : <span />}
            <span className="flex gap-2">
              <button type="button" onClick={() => setOpen(false)} className="btn-secondary px-4 py-2 text-sm">
                Batal
              </button>
              <button type="button" disabled={busy} onClick={() => void save()} className="btn-primary px-4 py-2 text-sm">
                {busy ? "Menyimpan…" : "Simpan jadwal"}
              </button>
            </span>
          </div>
        }
      >
        <div className="space-y-4 p-5">
          <label className="block">
            <span className="label">Zona waktu</span>
            <select value={tz} onChange={(e) => setTz(e.target.value)} className="input mt-1">
              {zones.map((z) => (
                <option key={z.tz} value={z.tz}>
                  {z.label}
                </option>
              ))}
            </select>
          </label>
          <ul className="divide-y divide-silver-100 rounded-2xl ring-1 ring-silver-200">
            {rows.map((r) => {
              const w = WEEKDAYS.find((x) => x.day === r.weekday);
              return (
                <li key={r.weekday} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                  <label className="flex w-28 items-center gap-2 text-sm font-semibold text-ink-900">
                    <input type="checkbox" checked={r.on} onChange={(e) => set(r.weekday, { on: e.target.checked })} className="h-4 w-4 accent-brand-500" />
                    {w?.label}
                  </label>
                  {r.on ? (
                    <span className="flex items-center gap-2 text-sm">
                      <input type="time" value={r.start} onChange={(e) => set(r.weekday, { start: e.target.value })} className="input w-28 py-1.5" />
                      <span className="text-silver-500">sampai</span>
                      <input type="time" value={r.end} onChange={(e) => set(r.weekday, { end: e.target.value })} className="input w-28 py-1.5" />
                    </span>
                  ) : (
                    <span className="text-sm text-silver-500">Libur</span>
                  )}
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            onClick={() => {
              const mon = rows.find((r) => r.weekday === 1);
              if (!mon) return;
              setRows((list) => list.map((x) => (x.weekday <= 5 ? { ...x, on: true, start: mon.start, end: mon.end } : x)));
            }}
            className="text-xs font-semibold text-brand-700 hover:underline"
          >
            Samakan jam Senin untuk Senin-Jumat
          </button>
          {others.length > 0 && (
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="label">Terapkan juga ke</span>
                <button
                  type="button"
                  onClick={() => setAlso((a) => (a.length === others.length ? [] : others.map((o) => o.id)))}
                  className="text-xs font-semibold text-brand-700 hover:underline"
                >
                  {also.length === others.length ? "Batal pilih semua" : "Pilih semua"}
                </button>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {others.map((o) => {
                  const on = also.includes(o.id);
                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => setAlso((a) => (on ? a.filter((x) => x !== o.id) : [...a, o.id]))}
                      className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 transition ${
                        on ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-ink-800 ring-silver-300 hover:bg-silver-50"
                      }`}
                    >
                      {on && <ICheck className="mr-1 inline h-3 w-3" />}
                      {o.name}
                    </button>
                  );
                })}
              </div>
              <p className="hint mt-1">Jadwal mingguan mereka diganti dengan jam di atas (termasuk zona waktu).</p>
            </div>
          )}
          <p className="hint">
            Di jam ini pegawai wajib masuk ruang kerja departemen dan menyalakan kamera. Absensi tercatat otomatis dari kamera; terlambat lebih dari 5 menit tercatat, dan pengingat dikirim 10 menit setelah jam mulai bila belum masuk. Pegawai mendapat
            notifikasi saat jadwalnya diubah.
          </p>
        </div>
      </Modal>
    </>
  );
}

/** Supervisor: one day off or other hours for a member. */
export function DayChangeButton({ userId, name, defaultDate }: { userId: string; name: string; defaultDate: string }) {
  const { supabase } = usePortal();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(defaultDate);
  const [kind, setKind] = useState<"off" | "shift">("off");
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("17:00");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (kind === "shift" && end <= start) return setError("Jam selesai harus setelah jam mulai.");
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.rpc("portal_schedule_exception_save", {
      p_user: userId,
      p_date: date,
      p_kind: kind,
      p_start: kind === "shift" ? start : "",
      p_end: kind === "shift" ? end : "",
      p_note: note.trim(),
    });
    setBusy(false);
    if (err) return setError(workError(err));
    setOpen(false);
    setNote("");
    router.refresh();
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-ink-800 ring-1 ring-silver-200 hover:ring-silver-400">
        <ICalendar className="h-3.5 w-3.5" />
        Ubah 1 hari
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Ubah jadwal satu hari · ${name}`}
        size="sm"
        footer={
          <div className="flex items-center justify-between gap-3">
            {error ? <p className="text-xs font-medium text-red-600">{error}</p> : <span />}
            <button type="button" disabled={busy || !date} onClick={() => void save()} className="btn-primary px-4 py-2 text-sm">
              {busy ? "Menyimpan…" : "Simpan"}
            </button>
          </div>
        }
      >
        <div className="space-y-4 p-5">
          <label className="block">
            <span className="label">Tanggal</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input mt-1" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            {(["off", "shift"] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                className={`rounded-2xl px-3 py-2.5 text-sm font-semibold ring-1 transition ${kind === k ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-ink-800 ring-silver-200"}`}
              >
                {k === "off" ? "Libur" : "Jam lain"}
              </button>
            ))}
          </div>
          {kind === "shift" && (
            <div className="flex items-center gap-2 text-sm">
              <input type="time" value={start} onChange={(e) => setStart(e.target.value)} className="input" />
              <span className="text-silver-500">sampai</span>
              <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} className="input" />
            </div>
          )}
          <label className="block">
            <span className="label">Catatan (opsional)</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className="input mt-1" placeholder="mis. Libur nasional, tukar shift" />
          </label>
        </div>
      </Modal>
    </>
  );
}

export function DeleteDayChange({ id }: { id: string }) {
  const { supabase } = usePortal();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      aria-label="Hapus perubahan"
      title="Hapus perubahan (kembali ke jadwal mingguan)"
      onClick={async () => {
        if (!confirm("Hapus perubahan ini? Hari itu kembali mengikuti jadwal mingguan.")) return;
        setBusy(true);
        const { error } = await supabase.rpc("portal_schedule_exception_delete", { p_id: id });
        setBusy(false);
        if (error) return alert(workError(error));
        router.refresh();
      }}
      className="rounded-full p-1.5 text-silver-500 hover:bg-red-50 hover:text-red-600"
    >
      <ITrash className="h-4 w-4" />
    </button>
  );
}

/** Member: ask for izin / sakit / cuti (approved by their head or function manager; leaders by the Executive Lead). */
export function LeaveRequestButton({ departmentId, today }: { departmentId: string; today: string }) {
  const { supabase, me } = usePortal();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<LeaveKind>("izin");
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(today);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const uploads = useUploads(`work/${departmentId}/${me.id}/`, 5);
  const fileRef = useRef<HTMLInputElement>(null);
  const days = start && end && end >= start ? daysInclusive(start, end) : 0;

  const close = () => {
    setOpen(false);
    uploads.discard();
  };
  const submit = async () => {
    if (reason.trim().length < 3) return setError("Tulis alasan (minimal 3 karakter).");
    if (!days) return setError("Tanggal selesai harus sama atau setelah tanggal mulai.");
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.rpc("portal_leave_request", {
      p_kind: kind,
      p_start: start,
      p_end: end,
      p_reason: reason.trim(),
      p_attachments: uploads.attachments,
    });
    setBusy(false);
    if (err) return setError(workError(err));
    uploads.reset();
    setReason("");
    setOpen(false);
    router.refresh();
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn-accent">
        <ICalendar className="h-4 w-4" />
        Ajukan izin
      </button>
      <Modal
        open={open}
        onClose={close}
        title="Ajukan izin, sakit atau cuti"
        footer={
          <div className="flex items-center justify-between gap-3">
            {error || uploads.notice ? <p className="text-xs font-medium text-red-600">{error ?? uploads.notice}</p> : <span className="text-xs text-silver-500">{days > 0 && `${days} hari`}</span>}
            <button type="button" disabled={busy || uploads.uploading} onClick={() => void submit()} className="btn-primary px-4 py-2 text-sm">
              {busy ? "Mengirim…" : "Kirim pengajuan"}
            </button>
          </div>
        }
      >
        <div className="space-y-4 p-5">
          <div className="grid grid-cols-3 gap-2">
            {LEAVE_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                className={`rounded-2xl px-3 py-2.5 text-sm font-semibold ring-1 transition ${kind === k ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-ink-800 ring-silver-200"}`}
              >
                {LEAVE_KIND[k]}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="label">Mulai</span>
              <input
                type="date"
                value={start}
                onChange={(e) => {
                  setStart(e.target.value);
                  if (e.target.value > end) setEnd(e.target.value);
                }}
                className="input mt-1"
              />
            </label>
            <label className="block">
              <span className="label">Sampai</span>
              <input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} className="input mt-1" />
            </label>
          </div>
          <label className="block">
            <span className="label">Alasan</span>
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} rows={3} className="input mt-1" placeholder="Jelaskan singkat alasannya" />
          </label>
          <div>
            <input
              ref={fileRef}
              type="file"
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files) uploads.add(e.target.files);
                e.target.value = "";
              }}
            />
            <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-800 hover:text-brand-700">
              <IClip className="h-4 w-4" />
              Lampirkan bukti (opsional, mis. surat dokter)
            </button>
            {uploads.items.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {uploads.items.map((u) => (
                  <PendingTile key={u.id} file={u} preview={u.preview} busy={u.status === "uploading"} error={u.error} onRemove={() => uploads.remove(u.id)} />
                ))}
              </div>
            )}
          </div>
          <p className="hint">Pengajuan dikirim ke pimpinan Anda (pimpinan departemen diajukan ke Executive Lead). Hari yang disetujui tercatat “Izin / cuti” di absensi.</p>
        </div>
      </Modal>
    </>
  );
}

export function CancelLeaveButton({ id }: { id: string }) {
  const { supabase } = usePortal();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        if (!confirm("Batalkan pengajuan ini?")) return;
        setBusy(true);
        const { error } = await supabase.rpc("portal_leave_cancel", { p_id: id });
        setBusy(false);
        if (error) return alert(workError(error));
        router.refresh();
      }}
      className="text-xs font-semibold text-silver-600 hover:text-red-600"
    >
      Batalkan
    </button>
  );
}
