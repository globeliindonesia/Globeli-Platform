import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth";
import { getSiteSettings } from "@/lib/settings";
import { AdminHeading } from "@/components/admin/ui";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Pengaturan" };

export default async function SettingsPage() {
  await requirePermission("settings");
  const settings = await getSiteSettings();

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <AdminHeading eyebrow="Pengaturan" title="Kontak & sosial media" description="Atur email, WhatsApp, dan link sosial media yang tampil di website." />
      <SettingsForm settings={settings} />
    </div>
  );
}
