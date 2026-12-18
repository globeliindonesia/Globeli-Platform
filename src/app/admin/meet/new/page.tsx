import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeading } from "@/components/admin/ui";
import { IArrowLeft } from "@/components/portal/icons";
import { requireStaff } from "@/lib/auth";
import { MeetingForm } from "../meeting-form";

export const metadata: Metadata = { title: "Rapat baru" };

export default async function NewMeetingPage() {
  const staff = await requireStaff();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/admin/meet" className="inline-flex items-center gap-1.5 text-sm font-semibold text-silver-600 hover:text-ink-900">
        <IArrowLeft className="h-4 w-4" />
        Meet
      </Link>
      <AdminHeading
        eyebrow="Meet"
        title={staff.isOwner ? "Buat rapat" : "Ajukan ruang rapat"}
        description={
          staff.isOwner
            ? "Rapat langsung terjadwal dan undangan terkirim ke peserta."
            : "Pengajuan dikirim ke Managing Director dan kepala departemen. Setelah disetujui, undangan terkirim ke peserta lewat notifikasi."
        }
      />
      <MeetingForm />
    </div>
  );
}
