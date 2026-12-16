/**
 * Handcarry handover airports, one per country (client-safe). The team carries the item to the
 * destination country's airport; the customer either picks it up there ("Ambil di bandara",
 * DB handover `meetup`) or we hand it to a local courier to their address (DB handover `delivery`).
 * Meetups happen only at these airports, never elsewhere.
 */
export const HANDOVER_AIRPORTS: Record<string, { name: string; short: string }> = {
  ID: { name: "Bandara Internasional Soekarno-Hatta (CGK), Tangerang", short: "Bandara Soekarno-Hatta" },
  SG: { name: "Bandara Changi (SIN), Singapura", short: "Bandara Changi" },
  TW: { name: "Bandara Internasional Taoyuan (TPE), Taiwan", short: "Bandara Taoyuan" },
  AU: { name: "Bandara Sydney Kingsford Smith (SYD), Australia", short: "Bandara Sydney" },
  HK: { name: "Bandara Internasional Hong Kong (HKG), Chek Lap Kok", short: "Bandara Hong Kong" },
  JP: { name: "Bandara Internasional Narita (NRT), Tokyo", short: "Bandara Narita" },
};

export const handoverAirport = (countryCode: string) => HANDOVER_AIRPORTS[countryCode] ?? null;
