import type { SVGProps } from "react";

/** Line icons for the Company Portal (24×24, currentColor). */
type P = SVGProps<SVGSVGElement>;

const base = (p: P) => ({
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
  ...p,
});

export const IHome = (p: P) => (
  <svg {...base(p)}>
    <path d="M3.5 10.5 12 4l8.5 6.5" />
    <path d="M5.5 9v10a1 1 0 0 0 1 1H10v-5.5h4V20h3.5a1 1 0 0 0 1-1V9" />
  </svg>
);
export const IChat = (p: P) => (
  <svg {...base(p)}>
    <path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-3.9A8 8 0 1 1 20 12Z" />
    <path d="M8.5 11h.01M12 11h.01M15.5 11h.01" strokeWidth={2.4} />
  </svg>
);
export const IBell = (p: P) => (
  <svg {...base(p)}>
    <path d="M6 9.5a6 6 0 1 1 12 0c0 5 2 6.5 2 6.5H4s2-1.5 2-6.5Z" />
    <path d="M10 19.5a2 2 0 0 0 4 0" />
  </svg>
);
export const IUsers = (p: P) => (
  <svg {...base(p)}>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
    <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2a6.5 6.5 0 0 1 3.5 5.8" />
  </svg>
);
export const IUser = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" />
  </svg>
);
export const IGrid = (p: P) => (
  <svg {...base(p)}>
    <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
    <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
    <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
    <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
  </svg>
);
export const IInbox = (p: P) => (
  <svg {...base(p)}>
    <path d="M3.5 13.5 6 5h12l2.5 8.5V19a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-5.5Z" />
    <path d="M3.5 13.5H8l1.5 2.5h5l1.5-2.5h4.5" />
  </svg>
);
export const IBag = (p: P) => (
  <svg {...base(p)}>
    <path d="M5 8h14l-1 12H6L5 8Z" />
    <path d="M9 8V6.5a3 3 0 0 1 6 0V8" />
  </svg>
);
export const IHeart = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20Z" />
  </svg>
);
export const IStar = (p: P) => (
  <svg {...base(p)}>
    <path d="m12 3.8 2.5 5.1 5.6.8-4 4 1 5.5-5.1-2.7-5 2.7 1-5.5-4.1-4 5.6-.8L12 3.8Z" />
  </svg>
);
export const IPen = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" />
    <path d="m13.5 6.5 4 4" />
  </svg>
);
export const IBox = (p: P) => (
  <svg {...base(p)}>
    <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
    <path d="m4 7.5 8 4.5 8-4.5M12 12v9" />
  </svg>
);
export const IImage = (p: P) => (
  <svg {...base(p)}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
    <circle cx="9" cy="10" r="1.8" />
    <path d="m20.5 16-4.5-4.5-8.5 8" />
  </svg>
);
export const IVideo = (p: P) => (
  <svg {...base(p)}>
    <rect x="3" y="6" width="13" height="12" rx="3" />
    <path d="m16 10.5 5-3v9l-5-3" />
  </svg>
);
export const IClip = (p: P) => (
  <svg {...base(p)}>
    <path d="m20 11.5-8.2 8.2a5 5 0 0 1-7.1-7.1l8.6-8.6a3.4 3.4 0 0 1 4.8 4.8l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8" />
  </svg>
);
export const ISmile = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M8.5 14.5a4.5 4.5 0 0 0 7 0" />
    <path d="M9 9.8h.01M15 9.8h.01" strokeWidth={2.6} />
  </svg>
);
export const IGif = (p: P) => (
  <svg {...base(p)}>
    <rect x="2.5" y="5" width="19" height="14" rx="3.5" />
    <path d="M10 10H8a1.5 1.5 0 0 0-1.5 1.5v1A1.5 1.5 0 0 0 8 14h1.5v-1.5M12.8 10v4M15.6 14v-4h2.4M15.6 12h1.9" strokeWidth={1.6} />
  </svg>
);
export const ISend = (p: P) => (
  <svg {...base(p)}>
    <path d="M20.5 3.5 10 14M20.5 3.5 14 20.5l-4-6.5-6.5-4 17-6.5Z" />
  </svg>
);
export const IReply = (p: P) => (
  <svg {...base(p)}>
    <path d="M9.5 8 4 13l5.5 5" />
    <path d="M4 13h10a6 6 0 0 1 6 6v.5" />
  </svg>
);
export const IMore = (p: P) => (
  <svg {...base(p)}>
    <path d="M5.5 12h.01M12 12h.01M18.5 12h.01" strokeWidth={3} />
  </svg>
);
export const IPin = (p: P) => (
  <svg {...base(p)}>
    <path d="M9 3.5h6l-1 5 3.5 3.5h-11L10 8.5l-1-5ZM12 12v8.5" />
  </svg>
);
export const ITrash = (p: P) => (
  <svg {...base(p)}>
    <path d="M4.5 7h15M10 11v6M14 11v6M6 7l1 12.5a1 1 0 0 0 1 .9h8a1 1 0 0 0 1-.9L18 7M9 7V4.5h6V7" />
  </svg>
);
export const ISearch = (p: P) => (
  <svg {...base(p)}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m20 20-4.2-4.2" />
  </svg>
);
export const IPlus = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
export const IX = (p: P) => (
  <svg {...base(p)}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);
export const ICheck = (p: P) => (
  <svg {...base(p)}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);
export const ICheckDouble = (p: P) => (
  <svg {...base(p)}>
    <path d="m2.5 12.5 4.5 4.5 9.5-9.5M11.5 16l1 1 9.5-9.5" />
  </svg>
);
export const IShield = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 3.5 19.5 6v5.5c0 4.5-3.2 8-7.5 9-4.3-1-7.5-4.5-7.5-9V6L12 3.5Z" />
    <path d="m9 12 2.2 2.2L15.5 10" />
  </svg>
);
export const IBriefcase = (p: P) => (
  <svg {...base(p)}>
    <rect x="3" y="7" width="18" height="13" rx="2.5" />
    <path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 12.5h18" />
  </svg>
);
export const ICalendar = (p: P) => (
  <svg {...base(p)}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </svg>
);
export const IPhone = (p: P) => (
  <svg {...base(p)}>
    <path d="M5 4h3.5l1.8 4.5-2.3 1.4a11 11 0 0 0 6.1 6.1l1.4-2.3L20 15.5V19a1.5 1.5 0 0 1-1.6 1.5A16 16 0 0 1 3.5 5.6 1.5 1.5 0 0 1 5 4Z" />
  </svg>
);
export const IMail = (p: P) => (
  <svg {...base(p)}>
    <rect x="3" y="5" width="18" height="14" rx="3" />
    <path d="m4 7 8 6 8-6" />
  </svg>
);
export const ICake = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 20.5h16M5 20.5V13a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7.5" />
    <path d="M5 15.5c1.2 1 2.3 1 3.5 0s2.3-1 3.5 0 2.3 1 3.5 0 2.3-1 3.5 0M12 11V8M12 5.5v-.01" />
  </svg>
);
export const IId = (p: P) => (
  <svg {...base(p)}>
    <rect x="3" y="5" width="18" height="14" rx="3" />
    <circle cx="9" cy="11" r="2" />
    <path d="M6 16a3.2 3.2 0 0 1 6 0M14.5 10h3.5M14.5 13.5h2.5" />
  </svg>
);
export const IGear = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2.8v2.4M12 18.8v2.4M4.4 4.4l1.7 1.7M17.9 17.9l1.7 1.7M2.8 12h2.4M18.8 12h2.4M4.4 19.6l1.7-1.7M17.9 6.1l1.7-1.7" />
  </svg>
);
export const IChart = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 20V4M4 20h16" />
    <path d="m7.5 15 3.5-4 3 2.5 5-6" />
  </svg>
);
export const IKey = (p: P) => (
  <svg {...base(p)}>
    <circle cx="8" cy="15" r="4.5" />
    <path d="m11.2 11.8 8.3-8.3M16.5 6.5l2.5 2.5M14.5 8.5l2 2" />
  </svg>
);
export const IEye = (p: P) => (
  <svg {...base(p)}>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
export const IEyeOff = (p: P) => (
  <svg {...base(p)}>
    <path d="M10 5.8A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.6 3.4M6.6 6.7C3.9 8.5 2.5 12 2.5 12S6 18.5 12 18.5a9.7 9.7 0 0 0 5.1-1.5M4 4l16 16" />
    <path d="M9.9 10a3 3 0 0 0 4.1 4.1" />
  </svg>
);
export const ILogout = (p: P) => (
  <svg {...base(p)}>
    <path d="M14 4.5h3.5a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5H14M10 16l4-4-4-4M14 12H4" />
  </svg>
);
export const IExternal = (p: P) => (
  <svg {...base(p)}>
    <path d="M14 4h6v6M20 4l-9 9M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10" />
  </svg>
);
export const IFile = (p: P) => (
  <svg {...base(p)}>
    <path d="M6.5 3.5h7l5 5v11a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1Z" />
    <path d="M13.5 3.5v5h5" />
  </svg>
);
export const IDownload = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14" />
  </svg>
);
export const IAt = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="3.8" />
    <path d="M15.8 12v1.5a2.7 2.7 0 0 0 5.2 0V12a9 9 0 1 0-3.6 7.2" />
  </svg>
);
export const ITag = (p: P) => (
  <svg {...base(p)}>
    <path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7L20.5 12 12 20.5l-8.5-8.3Z" />
    <path d="M8 8h.01" strokeWidth={2.8} />
  </svg>
);
export const IArrowLeft = (p: P) => (
  <svg {...base(p)}>
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </svg>
);
export const IChevronRight = (p: P) => (
  <svg {...base(p)}>
    <path d="m9 5 7 7-7 7" />
  </svg>
);
export const IChevronLeft = (p: P) => (
  <svg {...base(p)}>
    <path d="m15 5-7 7 7 7" />
  </svg>
);
export const IClock = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </svg>
);
export const IMenu = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </svg>
);
export const IGroup = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="8.5" r="3" />
    <circle cx="5.5" cy="10" r="2.3" />
    <circle cx="18.5" cy="10" r="2.3" />
    <path d="M7 19.5a5 5 0 0 1 10 0M1.8 18.5a3.8 3.8 0 0 1 5-3.3M22.2 18.5a3.8 3.8 0 0 0-5-3.3" />
  </svg>
);
export const ICamera = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.3l1.5-2.5h5.4L16.2 7h2.3A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5v-9Z" />
    <circle cx="12" cy="13" r="3.5" />
  </svg>
);
export const IType = (p: P) => (
  <svg {...base(p)}>
    <path d="M5 6.5V5h14v1.5M12 5v14M9 19h6" />
  </svg>
);
export const IPlay = (p: P) => (
  <svg {...base(p)} fill="currentColor" stroke="none">
    <path d="M8 5.5v13a.8.8 0 0 0 1.2.7l10.3-6.5a.8.8 0 0 0 0-1.4L9.2 4.8A.8.8 0 0 0 8 5.5Z" />
  </svg>
);
export const IPause = (p: P) => (
  <svg {...base(p)} fill="currentColor" stroke="none">
    <rect x="6.5" y="5" width="4" height="14" rx="1.2" />
    <rect x="13.5" y="5" width="4" height="14" rx="1.2" />
  </svg>
);
export const IVolume = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 9.5h3l5-4v13l-5-4H4v-5ZM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" />
  </svg>
);
export const IMute = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 9.5h3l5-4v13l-5-4H4v-5ZM16.5 9.5l5 5M21.5 9.5l-5 5" />
  </svg>
);
export const ILock = (p: P) => (
  <svg {...base(p)}>
    <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
  </svg>
);
export const ISparkle = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 3.5c.6 4.2 2.3 5.9 6.5 6.5-4.2.6-5.9 2.3-6.5 6.5-.6-4.2-2.3-5.9-6.5-6.5 4.2-.6 5.9-2.3 6.5-6.5ZM18.5 15.5c.3 1.8 1 2.5 2.8 2.8-1.8.3-2.5 1-2.8 2.8-.3-1.8-1-2.5-2.8-2.8 1.8-.3 2.5-1 2.8-2.8Z" />
  </svg>
);
export const ICrown = (p: P) => (
  <svg {...base(p)}>
    <path d="m3.5 8 4.5 4 4-6.5 4 6.5 4.5-4-2 10.5h-13l-2-10.5Z" />
  </svg>
);
export const ICopy = (p: P) => (
  <svg {...base(p)}>
    <rect x="8.5" y="8.5" width="12" height="12" rx="2.5" />
    <path d="M15.5 8.5V6a2.5 2.5 0 0 0-2.5-2.5H6A2.5 2.5 0 0 0 3.5 6v7A2.5 2.5 0 0 0 6 15.5h2.5" />
  </svg>
);
export const ISun = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
  </svg>
);
export const IMoon = (p: P) => (
  <svg {...base(p)}>
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
  </svg>
);
export const IMapPin = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" />
    <circle cx="12" cy="10" r="2.3" />
  </svg>
);
export const IGlobe = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M3.5 12h17M12 3.5c2.3 2.4 3.5 5.2 3.5 8.5s-1.2 6.1-3.5 8.5c-2.3-2.4-3.5-5.2-3.5-8.5S9.7 5.9 12 3.5Z" />
  </svg>
);
export const IBookmark = (p: P) => (
  <svg {...base(p)}>
    <path d="M6.5 4.5A1.5 1.5 0 0 1 8 3h8a1.5 1.5 0 0 1 1.5 1.5V21L12 17l-5.5 4V4.5Z" />
  </svg>
);
export const IMegaphone = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 10v4a1 1 0 0 0 1 1h2l9 4.5V4.5L7 9H5a1 1 0 0 0-1 1Z" />
    <path d="M7 15l1.2 4.5a1 1 0 0 0 1 .7h1.3M19 9.5a3.5 3.5 0 0 1 0 5" />
  </svg>
);
export const IPoll = (p: P) => (
  <svg {...base(p)}>
    <rect x="3.5" y="4.5" width="17" height="4" rx="2" />
    <rect x="3.5" y="10" width="11" height="4" rx="2" />
    <rect x="3.5" y="15.5" width="7" height="4" rx="2" />
  </svg>
);
export const IAward = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="9" r="5.5" />
    <path d="m8.5 13.3-1.5 7.2 5-2.5 5 2.5-1.5-7.2" />
    <path d="m12 6.5.8 1.6 1.7.2-1.2 1.2.3 1.7-1.6-.8-1.6.8.3-1.7-1.2-1.2 1.7-.2.8-1.6Z" strokeWidth={1.3} />
  </svg>
);
export const IHash = (p: P) => (
  <svg {...base(p)}>
    <path d="M9.5 3.5 7.5 20.5M16.5 3.5l-2 17M4 9h16.5M3.5 15H20" />
  </svg>
);
export const IFlame = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 21a6.5 6.5 0 0 0 6.5-6.5c0-4.5-4-6.5-4.5-11-3 2-4 4.5-4 7-1-.5-1.8-1.6-2-3C6.3 9.2 5.5 11.7 5.5 14.5A6.5 6.5 0 0 0 12 21Z" />
  </svg>
);
export const IPalette = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.6-1-2.6 0-1 .8-1.7 1.8-1.7h2.2a3.7 3.7 0 0 0 3.7-3.7c0-4.2-3.8-7.3-8.5-7.3Z" />
    <circle cx="7.8" cy="11.5" r="1" />
    <circle cx="10.5" cy="7.6" r="1" />
    <circle cx="15" cy="7.8" r="1" />
  </svg>
);
export const IMic = (p: P) => (
  <svg {...base(p)}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />
  </svg>
);
export const IMicOff = (p: P) => (
  <svg {...base(p)}>
    <path d="M15 9.5V6a3 3 0 0 0-5.7-1.3M9 9v2a3 3 0 0 0 4.6 2.5M5.5 11a6.5 6.5 0 0 0 10.8 4.9M18.5 11a6.4 6.4 0 0 1-.5 2.5M12 17.5V21M8.5 21h7M3.5 3.5l17 17" />
  </svg>
);
export const IVideoOff = (p: P) => (
  <svg {...base(p)}>
    <path d="M10 6h3a3 3 0 0 1 3 3v3.5M16 10.5l5-3v9l-3.4-2M15.6 17.2A3 3 0 0 1 13 18H6a3 3 0 0 1-3-3V9a3 3 0 0 1 2-2.8M3.5 3.5l17 17" />
  </svg>
);
export const IScreenShare = (p: P) => (
  <svg {...base(p)}>
    <rect x="2.5" y="4" width="19" height="13" rx="2.5" />
    <path d="M8 21h8M12 17v4M12 13.5v-6M9.2 10.2 12 7.5l2.8 2.7" />
  </svg>
);
export const IHand = (p: P) => (
  <svg {...base(p)}>
    <path d="M8 12.5V5.8a1.5 1.5 0 0 1 3 0V11M11 10.5V4.5a1.5 1.5 0 0 1 3 0v6M14 10.5V6a1.5 1.5 0 0 1 3 0v7.5a7 7 0 0 1-7 7h-.6a6 6 0 0 1-4.7-2.3l-2.4-3.1a1.6 1.6 0 0 1 2.4-2.1L8 14.5" />
  </svg>
);
export const IPhoneOff = (p: P) => (
  <svg {...base(p)}>
    <path d="M3.2 13.3c4.9-4.4 12.7-4.4 17.6 0 .6.6.7 1.5.2 2.2l-1.3 1.7a1.5 1.5 0 0 1-1.9.4l-2.4-1.2a1.5 1.5 0 0 1-.8-1.4v-1.6a12 12 0 0 0-5.2 0V15a1.5 1.5 0 0 1-.8 1.4l-2.4 1.2a1.5 1.5 0 0 1-1.9-.4L3 15.5c-.5-.7-.4-1.6.2-2.2Z" />
  </svg>
);
export const IRecord = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="8.5" />
    <circle cx="12" cy="12" r="3.8" fill="currentColor" stroke="none" />
  </svg>
);
export const IDoor = (p: P) => (
  <svg {...base(p)}>
    <path d="M5 20.5V4.5a1 1 0 0 1 1-1h9.5a1 1 0 0 1 1 1v16M3 20.5h18M13 12h.01" />
    <path d="M16.5 7.5H19a1 1 0 0 1 1 1v12" />
  </svg>
);
export const ILayoutGrid = (p: P) => (
  <svg {...base(p)}>
    <rect x="3.5" y="3.5" width="7.5" height="7.5" rx="2" />
    <rect x="13" y="3.5" width="7.5" height="7.5" rx="2" />
    <rect x="3.5" y="13" width="7.5" height="7.5" rx="2" />
    <rect x="13" y="13" width="7.5" height="7.5" rx="2" />
  </svg>
);
export const ILayoutSpeaker = (p: P) => (
  <svg {...base(p)}>
    <rect x="3" y="3.5" width="18" height="12" rx="2.5" />
    <rect x="3" y="17.5" width="5" height="3" rx="1" />
    <rect x="9.5" y="17.5" width="5" height="3" rx="1" />
    <rect x="16" y="17.5" width="5" height="3" rx="1" />
  </svg>
);
export const IFolder = (p: P) => (
  <svg {...base(p)}>
    <path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7.5Z" />
  </svg>
);
export const IUserPlus = (p: P) => (
  <svg {...base(p)}>
    <circle cx="10" cy="8" r="3.8" />
    <path d="M3.5 20a6.5 6.5 0 0 1 11.6-4M18.5 14v6M15.5 17h6" />
  </svg>
);
export const IList = (p: P) => (
  <svg {...base(p)}>
    <path d="M9 6.5h11.5M9 12h11.5M9 17.5h11.5M4 6.5h.01M4 12h.01M4 17.5h.01" strokeWidth={2} />
  </svg>
);
export const ISignal = (p: P) => (
  <svg {...base(p)}>
    <path d="M5 19v-3M9.67 19v-6M14.33 19v-9M19 19V7" strokeWidth={2.2} />
  </svg>
);
export const IUndo = (p: P) => (
  <svg {...base(p)}>
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
  </svg>
);
export const IFlag = (p: P) => (
  <svg {...base(p)}>
    <path d="M5 21V4" />
    <path d="M5 4.5c2.5-1.5 5-1.5 7.5 0s5 1.5 6.5 0v9c-1.5 1.5-4 1.5-6.5 0s-5-1.5-7.5 0" />
  </svg>
);
export const ICheckSquare = (p: P) => (
  <svg {...base(p)}>
    <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
    <path d="m8 12 2.8 2.8L16.5 9" />
  </svg>
);
export const ILink = (p: P) => (
  <svg {...base(p)}>
    <path d="M10 14a4 4 0 0 0 5.7 0l3.1-3.1a4 4 0 0 0-5.7-5.7L11.6 6.7" />
    <path d="M14 10a4 4 0 0 0-5.7 0l-3.1 3.1a4 4 0 0 0 5.7 5.7l1.5-1.5" />
  </svg>
);
export const IArchive = (p: P) => (
  <svg {...base(p)}>
    <rect x="3" y="4" width="18" height="4.5" rx="1.5" />
    <path d="M5 8.5V18a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5" />
    <path d="M10 12.5h4" />
  </svg>
);
export const IHistory = (p: P) => (
  <svg {...base(p)}>
    <path d="M3.5 12a8.5 8.5 0 1 0 2.5-6" />
    <path d="M3.5 4v4h4" />
    <path d="M12 8v4.5l3 2" />
  </svg>
);
