import { IconPlane, IconSwap } from "./icons";

type Stop = { code: string; city: string };

/**
 * Boarding-pass style card. The perforation notches take the colour of the
 * section behind the card via `notchClass`.
 */
export function BoardingPass({
  from,
  to,
  label,
  detail,
  accent = false,
  twoWay = false,
  notchClass = "bg-silver-100",
  className = "",
}: {
  from: Stop;
  to: Stop;
  label: string;
  detail: string;
  accent?: boolean;
  /** Show a two-way (⇄) badge instead of the plane: route served in both directions. */
  twoWay?: boolean;
  notchClass?: string;
  className?: string;
}) {
  return (
    <div
      className={`relative flex overflow-hidden rounded-[22px] bg-white shadow-[0_30px_60px_-28px_rgba(22,22,23,0.35)] ring-1 ring-silver-200 ${className}`}
    >
      <div className="flex-1 p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-[0.3em] text-silver-500">
            {label}
          </span>
          {accent && (
            <span className="rounded-full bg-gradient-to-r from-brand-400 to-brand-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
              Premium
            </span>
          )}
        </div>
        <div className="mt-5 flex items-center gap-3">
          <StopBlock stop={from} />
          <div className="relative flex flex-1 items-center">
            <span className="h-px flex-1 border-t border-dashed border-silver-400" />
            <span
              className={`mx-1 flex h-8 w-8 items-center justify-center rounded-full text-white ${
                twoWay ? "bg-gradient-to-br from-brand-400 to-brand-600" : "bg-ink-900"
              }`}
            >
              {twoWay ? <IconSwap className="h-4 w-4" /> : <IconPlane className="h-4 w-4 rotate-45" />}
            </span>
            <span className="h-px flex-1 border-t border-dashed border-silver-400" />
          </div>
          <StopBlock stop={to} align="right" />
        </div>
        <p className="mt-5 text-xs text-silver-600">{detail}</p>
      </div>

      {/* Perforation */}
      <div className="relative w-px border-l border-dashed border-silver-300">
        <span className={`absolute -left-3 -top-3 h-6 w-6 rounded-full ${notchClass}`} />
        <span className={`absolute -bottom-3 -left-3 h-6 w-6 rounded-full ${notchClass}`} />
      </div>

      {/* Stub with barcode */}
      <div className="flex w-16 flex-col items-center justify-center gap-[3px] py-5 sm:w-20">
        {[3, 1, 2, 1, 3, 2, 1, 1, 3, 1, 2, 2, 1, 3].map((w, i) => (
          <span key={i} className="block w-9 bg-ink-800" style={{ height: w }} />
        ))}
      </div>
    </div>
  );
}

function StopBlock({ stop, align = "left" }: { stop: Stop; align?: "left" | "right" }) {
  return (
    <div className={align === "right" ? "text-right" : ""}>
      <p className="text-2xl font-extrabold tracking-tight text-ink-900 sm:text-3xl">{stop.code}</p>
      <p className="text-xs text-silver-600">{stop.city}</p>
    </div>
  );
}
