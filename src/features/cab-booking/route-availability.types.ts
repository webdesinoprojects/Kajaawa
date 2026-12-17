/**
 * Cab stock route by route, as Admin → Cab fares → Availability shows it (decided 17 Dec 2026):
 * pick a destination and a day; every route, airport transfer, taxi package and hourly city that
 * ticks the destination is listed with, for each cab it offers, the cabs in stock, booked and free.
 * Stock is shared: each line counts its pickup area's pool, so routes from the same area show the
 * same pool. Safe for the browser.
 */

/** One booking on this line on this day. Only sent to staff who can open Cab enquiries & bookings. */
export type LineBooking = {
  ref: string;
  name: string;
  /** "Dzire / Similar". */
  cab: string;
  pickupTime: string;
  /** Not paid yet: the cab is only held. */
  waiting: boolean;
};

export type LineCab = {
  /** The cab type's fixed short name. */
  key: string;
  name: string;
  /** Cabs of this type in the pool. */
  total: number;
  /** Taken in the whole pool on this day (booked or held, by any route). */
  taken: number;
  /** Of those, taken by this line. */
  here: number;
  /** total − taken; below 0 = overbooked. */
  free: number;
};

export type AvailabilityLine = {
  id: string;
  /** "Guwahati → Shillong", "Dawki & Mawlynnong Day Trip", "Hourly rental · Shillong". */
  title: string;
  /** Where the cab starts, which picks the pool: "Guwahati", "Shillong hotel". */
  pickup: string;
  /** The service area whose cabs it uses; null when the pickup is in no area (no cabs online). */
  pool: { name: string; cities: string[] } | null;
  cabs: LineCab[];
  /** Bookings on this line on this day (all cab types). */
  bookedHere: number;
  waitingHere: number;
  /** Null when the user can't open bookings. */
  bookings: LineBooking[] | null;
};

export type AvailabilityGroup = {
  id: "routes" | "airport" | "packages" | "hourly";
  title: string;
  lines: AvailabilityLine[];
};

export type RouteAvailability = {
  /** Destinations that have at least one line, A–Z, then NO_DESTINATION when some line ticks none. */
  destinations: { slug: string; name: string }[];
  destination: { slug: string; name: string } | null;
  /** YYYY-MM-DD. */
  date: string;
  /** Today in India time. */
  today: string;
  groups: AvailabilityGroup[];
  canSeeBookings: boolean;
};

/**
 * The picker's last choice: the lines that tick no destination (decided 17 Dec 2026), e.g. the
 * Assam-only routes while there is no Assam destination. Not a real destination's address.
 */
export const NO_DESTINATION = { slug: "no-destination", name: "Not on any destination" } as const;
