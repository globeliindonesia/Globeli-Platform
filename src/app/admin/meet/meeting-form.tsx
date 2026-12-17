"use client";

import { useMemo, useState } from "react";
import { Feedback, Field, useFormAction } from "@/components/portal/form-ui";
import { ICalendar, IClock, IUsers, IVideo } from "@/components/portal/icons";
import { PeoplePicker } from "@/components/portal/people-picker";
import { useMounted } from "@/components/portal/use-mounted";
import { usePortal } from "@/components/portal/portal-context";
import { MEET_MAX_PEOPLE } from "@/lib/portal/meet";
import { createMeeting, updateMeeting } from "./actions";

type Existing = {
  id: string;
  title: string;
  agenda: string;
  starts_at: string;
  ends_at: string;
  waiting_room: boolean;
  mute_on_join: boolean;
  screen_share: string;
  chat_enabled: boolean;
  locked: boolean;
};

const DURATIONS = [15, 30, 45, 60, 90, 120, 180, 240];

function pad(n: number) {
  return String(n).padStart(2, "0");
}

/** Local (device) date and time parts of an ISO timestamp. */
function localParts(iso: string) {
  const d = new Date(iso);
  return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}

/** The next quarter hour, at least 10 minutes away. */
function nextSlot() {
  const d = new Date(Date.now() + 10 * 60 * 1000);
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0);
  return d.toISOString();
}

function Toggle({ name, label, hint, defaultChecked }: { name: string; label: string; hint: string; defaultChecked: boolean }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-2xl p-3 transition hover:bg-silver-50">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="peer sr-only" />
      <span className="relative mt-0.5 h-6 w-11 shrink-0 rounded-full bg-silver-300 transition peer-checked:bg-ink-900 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-400 after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-ink-900">{label}</span>
        <span className="block text-xs leading-relaxed text-silver-600">{hint}</span>
      </span>
    </label>
  );
}

export function MeetingForm({ meeting }: { meeting?: Existing }) {
  const { me } = usePortal();
  const editing = Boolean(meeting);
  const { state, pending, run } = useFormAction(editing ? updateMeeting : createMeeting);
  const [start] = useState(() => localParts(meeting?.starts_at ?? nextSlot()));
  const initialDuration = meeting ? Math.round((new Date(meeting.ends_at).getTime() - new Date(meeting.starts_at).getTime()) / 60000) : 60;
  const [date, setDate] = useState(start.date);
  const [time, setTime] = useState(start.time);
  const [duration, setDuration] = useState(initialDuration);
  const [members, setMembers] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const durations = useMemo(() => (DURATIONS.includes(initialDuration) ? DURATIONS : [...DURATIONS, initialDuration].sort((a, b) => a - b)), [initialDuration]);
  const startsAt = useMemo(() => {
    const d = new Date(`${date}T${time}`);
    return Number.isFinite(d.getTime()) ? d : null;
  }, [date, time]);
  const endsAt = startsAt ? new Date(startsAt.getTime() + duration * 60000) : null;
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  // Defaults come from the device clock and time zone, which the server does not know: render the form in the browser only.
  const mounted = useMounted();

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    if (!startsAt || !endsAt) return setError("Isi tanggal dan jam rapat.");
    if (!editing && members.length < 1) return setError("Undang minimal satu orang.");
    const fd = new FormData(e.currentTarget);
    fd.set("starts_at", startsAt.toISOString());
    fd.set("ends_at", endsAt.toISOString());
    for (const id of members) fd.append("members", id);
    run(fd);
  };

  if (!mounted) return <div className="card-float h-[560px] animate-pulse rounded-[28px]" aria-busy="true" />;

  return (
    <form onSubmit={submit} className="space-y-6">
      {meeting && <input type="hidden" name="id" value={meeting.id} />}
      <section className="card-float space-y-5 rounded-[28px] p-5 sm:p-7">
        <Field label="Judul rapat">
          <input name="title" required minLength={3} maxLength={120} defaultValue={meeting?.title} className="input" placeholder="Contoh: Evaluasi pesanan minggu ini" />
        </Field>
        <Field label="Agenda" optional hint="Poin yang akan dibahas. Peserta melihatnya di undangan.">
          <textarea name="agenda" rows={4} maxLength={4000} defaultValue={meeting?.agenda} className="input min-h-28" placeholder={"1. Laporan pesanan\n2. Kendala pengiriman\n3. Rencana minggu depan"} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Tanggal">
            <span className="relative block">
              <ICalendar className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-silver-500" />
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required className="input !pl-10" />
            </span>
          </Field>
          <Field label="Jam mulai">
            <span className="relative block">
              <IClock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-silver-500" />
              <input type="time" value={time} onChange={(e) => setTime(e.target.value)} required step={300} className="input !pl-10" />
            </span>
          </Field>
          <Field label="Durasi">
            <select value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="input">
              {durations.map((d) => (
                <option key={d} value={d}>
                  {d < 60 ? `${d} menit` : d % 60 === 0 ? `${d / 60} jam` : `${Math.floor(d / 60)} jam ${d % 60} menit`}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {startsAt && endsAt && (
          <p className="text-xs text-silver-600">
            {startsAt.toLocaleString("id-ID", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })} -{" "}
            {endsAt.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })} · zona waktu perangkat Anda ({zone}). Peserta di negara
            lain melihat jam sesuai lokasi mereka.
          </p>
        )}
      </section>

      {!editing && (
        <section className="card-float space-y-4 rounded-[28px] p-5 sm:p-7">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 font-semibold text-ink-900">
                <IUsers className="h-5 w-5 text-brand-600" />
                Undang peserta
              </h2>
              <p className="mt-1 text-sm text-silver-600">
                Anda host. Pilih 1-{MEET_MAX_PEOPLE - 1} orang lagi ({members.length + 1}/{MEET_MAX_PEOPLE}).
              </p>
            </div>
          </div>
          <PeoplePicker selected={members} onChange={setMembers} max={MEET_MAX_PEOPLE - 1} exclude={[me.id]} />
        </section>
      )}

      <section className="card-float rounded-[28px] p-3 sm:p-4">
        <h2 className="flex items-center gap-2 px-3 pt-2 pb-1 font-semibold text-ink-900">
          <IVideo className="h-5 w-5 text-brand-600" />
          Pengaturan ruang
        </h2>
        <div className="grid gap-1 sm:grid-cols-2">
          <Toggle name="waiting_room" label="Ruang tunggu" hint="Peserta menunggu sampai host atau co-host mengizinkan masuk." defaultChecked={meeting?.waiting_room ?? true} />
          <Toggle name="mute_on_join" label="Mikrofon mati saat masuk" hint="Peserta masuk dalam keadaan senyap." defaultChecked={meeting?.mute_on_join ?? false} />
          <Toggle name="chat_enabled" label="Chat peserta" hint="Kalau mati, hanya host dan co-host yang bisa menulis di chat." defaultChecked={meeting?.chat_enabled ?? true} />
          <label className="flex items-start gap-3 rounded-2xl p-3">
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-ink-900">Berbagi layar</span>
              <select name="screen_share" defaultValue={meeting?.screen_share ?? "everyone"} className="input mt-1.5 !py-2">
                <option value="everyone">Semua peserta</option>
                <option value="hosts">Hanya host & co-host</option>
              </select>
            </span>
          </label>
          {editing && <Toggle name="locked" label="Kunci rapat" hint="Tidak ada yang bisa meminta masuk lagi, kecuali host dan co-host." defaultChecked={meeting?.locked ?? false} />}
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="btn-accent">
          {pending ? "Menyimpan…" : editing ? "Simpan perubahan" : me.isOwner ? "Jadwalkan rapat" : "Ajukan ke Founder / Co-Founder"}
        </button>
        {error && <Feedback state={{ error }} />}
        <Feedback state={state} />
      </div>
      {!editing && !me.isOwner && (
        <p className="text-xs text-silver-600">Undangan dikirim ke peserta setelah Founder atau Co-Founder menyetujui pengajuan ini.</p>
      )}
    </form>
  );
}
