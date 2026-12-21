"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Avatar } from "@/components/portal/avatar";
import { ICheck, IHistory } from "@/components/portal/icons";
import { usePortal } from "@/components/portal/portal-context";
import { APPROVAL, ATTENDANCE, durationLabel, workError, type AttendanceApproval, type AttendanceStatus } from "@/lib/portal/work";
import { Chip } from "../../workspace-ui";

export type AttendanceRow = {
  userId: string;
  role: string | null;
  attendanceId: string | null;
  status: AttendanceStatus | null;
  approval: AttendanceApproval | null;
  scheduled: string | null;
  firstIn: string | null;
  lastOut: string | null;
  worked: number;
  late: number;
  early: number;
  note: string | null;
  canReview: boolean;
  /** Clocked-in blocks on a 24-hour bar of the member's own day, in percent. */
  bars: { left: number; width: number; open: boolean }[];
  /** Scheduled hours on the same bar. */
  shift: { left: number; width: number } | null;
};

const FINAL: AttendanceStatus[] = ["present", "late", "absent", "leave", "no_session"];

export function AttendanceTable({ rows, departmentId, date, canRefresh }: { rows: AttendanceRow[]; departmentId: string; date: string; canRefresh: boolean }) {
  const { supabase, person } = usePortal();
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>([]);
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const reviewable = rows.filter((r) => r.canReview && r.attendanceId && r.status && FINAL.includes(r.status));
  const allIds = reviewable.map((r) => r.attendanceId as string);

  const review = async (ids: string[], approve: boolean) => {
    if (!ids.length) return;
    if (!approve && !note.trim()) return setMessage("Tulis alasan penolakan.");
    setBusy(true);
    setMessage(null);
    const { data, error } = await supabase.rpc("portal_attendance_review", { p_ids: ids, p_approve: approve, p_note: note.trim() });
    setBusy(false);
    if (error) return setMessage(workError(error));
    setMessage(`${data ?? 0} hari ${approve ? "disetujui" : "ditolak"}.`);
    setSelected([]);
    setRejecting(false);
    setNote("");
    router.refresh();
  };

  const refresh = async () => {
    setBusy(true);
    setMessage(null);
    const { error } = await supabase.rpc("portal_attendance_refresh", { p_department: departmentId, p_date: date });
    setBusy(false);
    if (error) return setMessage(workError(error));
    router.refresh();
  };

  return (
    <div>
      {(reviewable.length > 0 || canRefresh) && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {reviewable.length > 0 && (
            <>
              <button type="button" disabled={busy || selected.length === 0} onClick={() => void review(selected, true)} className="btn-primary px-4 py-2 text-sm">
                <ICheck className="h-4 w-4" />
                Setujui{selected.length > 0 && ` (${selected.length})`}
              </button>
              <button type="button" disabled={busy || selected.length === 0} onClick={() => setRejecting((v) => !v)} className="btn-secondary px-4 py-2 text-sm">
                Tolak
              </button>
              <button
                type="button"
                onClick={() => setSelected(selected.length === allIds.length ? [] : allIds)}
                className="text-xs font-semibold text-silver-600 hover:text-ink-900"
              >
                {selected.length === allIds.length ? "Batal pilih" : "Pilih semua yang bisa direview"}
              </button>
            </>
          )}
          {canRefresh && (
            <button type="button" disabled={busy} onClick={() => void refresh()} className="ml-auto inline-flex items-center gap-1.5 text-xs font-semibold text-silver-600 hover:text-ink-900">
              <IHistory className="h-4 w-4" />
              Hitung ulang
            </button>
          )}
        </div>
      )}
      {rejecting && (
        <div className="mb-3 flex flex-wrap gap-2">
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className="input min-w-0 flex-1" placeholder="Alasan penolakan (dikirim ke pegawai)" autoFocus />
          <button type="button" disabled={busy} onClick={() => void review(selected, false)} className="rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50">
            Tolak {selected.length} hari
          </button>
        </div>
      )}
      {message && <p className="mb-3 text-sm font-medium text-ink-800">{message}</p>}

      <div className="-mx-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5" data-lenis-prevent>
        <table className="w-full min-w-[900px] border-separate border-spacing-0 text-sm">
          <thead>
            <tr className="text-left text-xs text-silver-500">
              <th className="w-8 py-2" />
              <th className="py-2 pr-3 font-semibold">Pegawai</th>
              <th className="px-2 py-2 font-semibold">Status</th>
              <th className="px-2 py-2 font-semibold">Jadwal</th>
              <th className="px-2 py-2 font-semibold">Masuk</th>
              <th className="px-2 py-2 font-semibold">Keluar</th>
              <th className="px-2 py-2 font-semibold">Kerja</th>
              <th className="w-[22%] px-2 py-2 font-semibold">Linimasa 24 jam</th>
              <th className="px-2 py-2 font-semibold">Persetujuan</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const p = person(r.userId);
              const pick = r.canReview && r.attendanceId && r.status && FINAL.includes(r.status);
              const status = r.status ? ATTENDANCE[r.status] : null;
              const approval = r.approval ? APPROVAL[r.approval] : null;
              return (
                <tr key={r.userId} className="align-middle">
                  <td className="border-t border-silver-100 py-3">
                    {pick && (
                      <input
                        type="checkbox"
                        checked={selected.includes(r.attendanceId as string)}
                        onChange={(e) => setSelected((s) => (e.target.checked ? [...s, r.attendanceId as string] : s.filter((x) => x !== r.attendanceId)))}
                        className="h-4 w-4 accent-brand-500"
                        aria-label={`Pilih ${p?.name ?? "pegawai"}`}
                      />
                    )}
                  </td>
                  <td className="border-t border-silver-100 py-3 pr-3">
                    <span className="flex items-center gap-2.5">
                      <Avatar person={p} size="sm" />
                      <span className="min-w-0 leading-tight">
                        <span className="block truncate font-semibold text-ink-900">{p?.name ?? "?"}</span>
                        <span className="block truncate text-[11px] text-silver-500">{r.role ?? p?.position ?? "Anggota"}</span>
                      </span>
                    </span>
                  </td>
                  <td className="border-t border-silver-100 px-2 py-3">
                    {status ? (
                      <span className="flex flex-col items-start gap-1">
                        <Chip className={status.className}>{status.label}</Chip>
                        {r.late > 0 && <span className="text-[11px] font-semibold text-orange-600">telat {durationLabel(r.late * 60)}</span>}
                        {r.early > 0 && <span className="text-[11px] font-semibold text-orange-600">pulang cepat {durationLabel(r.early * 60)}</span>}
                      </span>
                    ) : (
                      <span className="text-xs text-silver-400">Tidak ada jadwal</span>
                    )}
                  </td>
                  <td className="border-t border-silver-100 px-2 py-3 text-xs text-silver-700">{r.scheduled ?? "-"}</td>
                  <td className="border-t border-silver-100 px-2 py-3 font-mono text-xs tabular-nums">{r.firstIn ?? "-"}</td>
                  <td className="border-t border-silver-100 px-2 py-3 font-mono text-xs tabular-nums">{r.status === "working" ? <span className="font-sans font-semibold text-emerald-700">masih kerja</span> : (r.lastOut ?? "-")}</td>
                  <td className="border-t border-silver-100 px-2 py-3 font-semibold text-ink-900">{r.worked > 0 ? durationLabel(r.worked) : "-"}</td>
                  <td className="border-t border-silver-100 px-2 py-3">
                    <div className="relative h-3 overflow-hidden rounded-full bg-silver-100" title="00.00 - 24.00 (zona waktu pegawai)">
                      {r.shift && <span className="absolute inset-y-0 rounded-full bg-silver-300/70" style={{ left: `${r.shift.left}%`, width: `${r.shift.width}%` }} />}
                      {r.bars.map((b, i) => (
                        <span
                          key={i}
                          className={`absolute inset-y-0.5 rounded-full ${b.open ? "animate-pulse bg-emerald-500" : "bg-emerald-600"}`}
                          style={{ left: `${b.left}%`, width: `${Math.max(b.width, 0.6)}%` }}
                        />
                      ))}
                    </div>
                  </td>
                  <td className="border-t border-silver-100 px-2 py-3">
                    {approval && r.status && FINAL.includes(r.status) ? (
                      <span className="flex flex-col items-start gap-1">
                        <Chip className={approval.className}>{approval.label}</Chip>
                        {r.note && <span className="max-w-[180px] text-[11px] text-silver-600">{r.note}</span>}
                        {pick && r.approval === "pending" && (
                          <button type="button" disabled={busy} onClick={() => void review([r.attendanceId as string], true)} className="text-[11px] font-semibold text-brand-700 hover:underline">
                            Setujui
                          </button>
                        )}
                      </span>
                    ) : (
                      <span className="text-xs text-silver-400">-</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-silver-500">
        Bar hijau = kamera menyala di ruang kerja (tercatat bekerja); bar abu = jam jadwal. Hari bisa disetujui setelah selesai. Absensi anggota disetujui pimpinannya;
        absensi pimpinan disetujui Executive Lead.
      </p>
    </div>
  );
}
