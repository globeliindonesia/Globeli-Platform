import type { ReactNode } from "react";

/** Spaced caps label with rules on both sides, echoing the logo tagline. */
export function Eyebrow({
  children,
  tone = "dark",
  align = "center",
}: {
  children: ReactNode;
  tone?: "dark" | "light";
  align?: "center" | "left";
}) {
  const line = tone === "dark" ? "bg-gradient-to-r from-brand-400 to-brand-600" : "bg-gradient-to-r from-brand-400 to-brand-500";
  const text = tone === "dark" ? "text-ink-800" : "text-white/85";
  return (
    <p
      className={`flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.35em] ${text} ${
        align === "center" ? "justify-center" : ""
      }`}
    >
      <span aria-hidden className={`h-px w-8 ${line}`} />
      {children}
      {align === "center" && <span aria-hidden className={`h-px w-8 ${line}`} />}
    </p>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "center",
}: {
  eyebrow: string;
  title: ReactNode;
  description?: ReactNode;
  align?: "center" | "left";
}) {
  return (
    <div data-reveal className={align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      <Eyebrow align={align}>{eyebrow}</Eyebrow>
      <h2 className="mt-5 text-3xl font-bold tracking-tight text-ink-900 sm:text-[2.6rem] sm:leading-[1.1]">
        {title}
      </h2>
      {description && (
        <p className="mt-4 text-base leading-relaxed text-silver-600 sm:text-lg">
          {description}
        </p>
      )}
    </div>
  );
}

/** Two-letter country badge, used instead of flag emoji for a cleaner look. */
export function CountryCode({
  code,
  className = "",
}: {
  code: string;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-md border border-silver-300 bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold tracking-wider text-ink-700 ${className}`}
    >
      {code}
    </span>
  );
}

/** Country flag (SVG from flag-icons, MIT, in public/flags) for the open-route countries and Indonesia. */
export function Flag({ code, className = "h-5 w-[27px]" }: { code: string; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- tiny static SVG
    <img src={`/flags/${code.toLowerCase()}.svg`} alt="" className={`shrink-0 rounded-[4px] object-cover ring-1 ring-black/10 ${className}`} />
  );
}
