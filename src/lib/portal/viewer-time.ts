import "server-only";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { DEFAULT_TIME_ZONE, isTimeZone, TIME_ZONE_COOKIE } from "./time";

/**
 * Time zone for server-rendered dates: the browser's zone saved in the `bl_tz` cookie, else the zone Vercel derives
 * from the visitor's IP, else Jakarta.
 */
export const getViewerTimeZone = cache(async (): Promise<string> => {
  const saved = (await cookies()).get(TIME_ZONE_COOKIE)?.value;
  if (isTimeZone(saved)) return saved;
  const fromIp = (await headers()).get("x-vercel-ip-timezone");
  if (isTimeZone(fromIp)) return fromIp;
  return DEFAULT_TIME_ZONE;
});

export type ViewerPlace = { city: string | null; country: string | null; timeZone: string | null };

/** Where the request comes from (Vercel IP geolocation headers; empty locally). Not stored anywhere. */
export const getViewerPlace = cache(async (): Promise<ViewerPlace> => {
  const h = await headers();
  let city = h.get("x-vercel-ip-city");
  try {
    city = city ? decodeURIComponent(city) : null;
  } catch {
    city = null;
  }
  const country = h.get("x-vercel-ip-country");
  const timeZone = h.get("x-vercel-ip-timezone");
  return {
    city: city && city.length <= 80 ? city : null,
    country: country && /^[A-Z]{2}$/.test(country) ? country : null,
    timeZone: isTimeZone(timeZone) ? timeZone : null,
  };
});
