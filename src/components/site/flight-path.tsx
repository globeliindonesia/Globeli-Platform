/**
 * Decorative dashed flight arc with a paper plane travelling along it,
 * echoing the orbit and paper plane in the logo.
 */
export function FlightPath({ className = "" }: { className?: string }) {
  const d = "M10 170 C 120 40, 300 10, 470 90";
  return (
    <svg viewBox="0 0 480 190" fill="none" aria-hidden className={className}>
      <defs>
        <linearGradient id="fp-grad" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#ff9d01" stopOpacity="0" />
          <stop offset="0.35" stopColor="#ff9d01" />
          <stop offset="1" stopColor="#fe4b01" />
        </linearGradient>
      </defs>
      <path
        d={d}
        stroke="url(#fp-grad)"
        strokeWidth="2"
        strokeDasharray="6 6"
        strokeLinecap="round"
        className="animate-dash"
      />
      <circle cx="10" cy="170" r="5" fill="#ff9d01" />
      <circle cx="10" cy="170" r="11" stroke="#ff9d01" strokeOpacity="0.35" />
      <g>
        <path d="M-9 -7 L11 0 L-9 7 L-4 0 Z" fill="#fe4b01" />
        <animateMotion dur="6s" repeatCount="indefinite" rotate="auto" path={d} />
      </g>
    </svg>
  );
}
