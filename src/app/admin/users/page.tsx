import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AdminHeading } from "@/components/admin/ui";
import { RoleForm } from "./role-form";

export const metadata: Metadata = { title: "Pengguna" };

const ROLE_HELP = [
  { role: "admin", text: "Akses penuh, termasuk kelola pengguna dan pengaturan." },
  { role: "editor", text: "Kelola konten, produk, dan media." },
  { role: "viewer", text: "Akun staf baru yang belum diberi akses. Bisa masuk, tapi belum bisa membuka CMS." },
];

export default async function UsersPage() {
  const admin = await requireAdmin();
  const supabase = await createClient();
  const { data: users, error } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, created_at")
    .order("created_at", { ascending: true });

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <AdminHeading
        eyebrow="Pengguna"
        title="Pengguna & role"
        description="Atur siapa yang bisa mengelola CMS. Akun tim dibuat di Supabase (Authentication → Users → Add user), lalu role-nya diatur di sini. Akun pembeli (Google / Facebook) terpisah dan tidak muncul di sini; lihat menu Pelanggan."
      />

      <div className="grid gap-3 sm:grid-cols-3">
        {ROLE_HELP.map((r) => (
          <div key={r.role} className="card-float rounded-[22px] p-4">
            <p className="font-medium capitalize text-ink-900">{r.role}</p>
            <p className="mt-1 text-sm text-silver-600">{r.text}</p>
          </div>
        ))}
      </div>

      {error ? (
        <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          Gagal memuat pengguna.
        </p>
      ) : (
        <div className="overflow-x-auto card-float rounded-[22px]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-silver-200 bg-silver-50 text-xs uppercase text-silver-600">
              <tr>
                <th className="px-4 py-3 font-medium">Nama</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Bergabung</th>
                <th className="px-4 py-3 font-medium">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-silver-100">
              {users?.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 text-ink-900">
                    {u.full_name || "—"}
                    {u.id === admin.id && (
                      <span className="ml-2 rounded bg-brand-50 px-1.5 py-0.5 text-xs text-brand-700">
                        Kamu
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-silver-600">{u.email}</td>
                  <td className="px-4 py-3 text-silver-600">
                    {new Date(u.created_at).toLocaleDateString("id-ID", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </td>
                  <td className="px-4 py-3">
                    <RoleForm userId={u.id} role={u.role} disabled={u.id === admin.id} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
