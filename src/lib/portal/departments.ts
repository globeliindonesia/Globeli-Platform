import "server-only";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

/** A department with its head's name, for pickers and lists (same shape as DepartmentOption in admin/users/forms). */
export type DepartmentRow = {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  headId: string | null;
  headName: string | null;
  sortOrder: number;
};

/** Every department in display order (RLS: any active portal member can read them). */
export async function getDepartments(supabase: Client): Promise<DepartmentRow[]> {
  const { data } = await supabase
    .from("portal_departments")
    .select("id, name, description, permissions, head_id, sort_order, head:profiles!portal_departments_head_id_fkey(full_name, email)")
    .order("sort_order")
    .order("name");
  return (data ?? []).map((d) => ({
    id: d.id,
    name: d.name,
    description: d.description,
    permissions: d.permissions,
    headId: d.head_id,
    headName: d.head ? d.head.full_name || d.head.email : null,
    sortOrder: d.sort_order,
  }));
}
