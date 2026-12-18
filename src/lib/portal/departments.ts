import "server-only";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

/** A function inside a department (e.g. IT → Platform) with its manager. */
export type FunctionRow = {
  id: string;
  departmentId: string;
  name: string;
  description: string;
  permissions: string[];
  managerId: string | null;
  managerName: string | null;
};

/** A department with its head's name and its functions, for pickers and lists (same shape as DepartmentOption in admin/users/forms). */
export type DepartmentRow = {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  headId: string | null;
  headName: string | null;
  sortOrder: number;
  functions: FunctionRow[];
};

/** Every department in display order, each with its functions (RLS: any active portal member can read them). */
export async function getDepartments(supabase: Client): Promise<DepartmentRow[]> {
  const [{ data }, { data: fns }] = await Promise.all([
    supabase
      .from("portal_departments")
      .select("id, name, description, permissions, head_id, sort_order, head:profiles!portal_departments_head_id_fkey(full_name, email)")
      .order("sort_order")
      .order("name"),
    supabase
      .from("portal_department_functions")
      .select("id, department_id, name, description, permissions, manager_id, manager:profiles!portal_department_functions_manager_id_fkey(full_name, email)")
      .order("sort_order")
      .order("name"),
  ]);
  const functions: FunctionRow[] = (fns ?? []).map((f) => ({
    id: f.id,
    departmentId: f.department_id,
    name: f.name,
    description: f.description,
    permissions: f.permissions,
    managerId: f.manager_id,
    managerName: f.manager ? f.manager.full_name || f.manager.email : null,
  }));
  return (data ?? []).map((d) => ({
    id: d.id,
    name: d.name,
    description: d.description,
    permissions: d.permissions,
    headId: d.head_id,
    headName: d.head ? d.head.full_name || d.head.email : null,
    sortOrder: d.sort_order,
    functions: functions.filter((f) => f.departmentId === d.id),
  }));
}
