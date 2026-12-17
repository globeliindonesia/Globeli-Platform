"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import type { PortalPerson } from "@/lib/portal/shared";

type PortalContextValue = {
  me: PortalPerson & { isOwner: boolean };
  people: PortalPerson[];
  person: (id: string | null | undefined) => PortalPerson | null;
  supabase: ReturnType<typeof createClient>;
};

const PortalContext = createContext<PortalContextValue | null>(null);

/** Signed-in member, the company directory and one browser Supabase client for every portal widget. */
export function PortalProvider({
  me,
  people,
  children,
}: {
  me: PortalPerson & { isOwner: boolean };
  people: PortalPerson[];
  children: ReactNode;
}) {
  const [supabase] = useState(() => createClient());
  const value = useMemo(() => {
    const byId = new Map(people.map((p) => [p.id, p]));
    byId.set(me.id, { ...byId.get(me.id), ...me });
    return { me, people, person: (id: string | null | undefined) => (id ? (byId.get(id) ?? null) : null), supabase };
  }, [me, people, supabase]);
  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>;
}

export function usePortal(): PortalContextValue {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error("usePortal() outside <PortalProvider>");
  return ctx;
}
