import { IGroup } from "@/components/portal/icons";

/** Round tile for a group chat (groups have no photo). */
export function GroupAvatar({ title, size = "md" }: { title: string; size?: "sm" | "md" | "lg" | "xl" }) {
  const dim = { sm: "h-8 w-8", md: "h-11 w-11", lg: "h-12 w-12", xl: "h-20 w-20" }[size];
  return (
    <span className={`relative flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-ink-700 to-ink-900 text-white ${dim}`}>
      <IGroup className="h-[52%] w-[52%]" />
      <span className="bg-brand-gradient absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full ring-2 ring-white" aria-hidden />
      <span className="sr-only">{title}</span>
    </span>
  );
}
