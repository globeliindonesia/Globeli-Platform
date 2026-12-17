import { redirect } from "next/navigation";

/** Old "Akun saya" address: everything moved to Profil saya. */
export default function AccountPage() {
  redirect("/admin/profile");
}
