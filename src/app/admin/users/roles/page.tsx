import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/auth";

/** Roles were replaced by departments (2026-12-18): business access is set per department. */
export default async function RolesPage() {
  await requireOwner();
  redirect("/admin/departments");
}
