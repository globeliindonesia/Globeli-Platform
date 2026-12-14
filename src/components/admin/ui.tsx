import type { ReactNode } from "react";
import { Eyebrow } from "@/components/site/ui";

/** Page heading for CMS pages: same eyebrow + headline style as the website. */
export function AdminHeading({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div data-reveal className="flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <Eyebrow align="left">{eyebrow}</Eyebrow>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-ink-900">{title}</h1>
        {description && <p className="mt-2 text-sm leading-relaxed text-silver-600">{description}</p>}
      </div>
      {actions}
    </div>
  );
}
