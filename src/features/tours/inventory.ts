/**
 * Tour inventory (client request, 30 Dec 2026; it was tents and rooms the day before): how many
 * adults and children each package takes on each start date. Packages never share places. Only a date
 * filled in can be booked online; on any other, and when the places are gone, the customer sends a
 * query for that date (client request, 31 Dec 2026; a package never filled had no limit before). A
 * trip of several days counts on its start date only.
 *
 * The numbers are in `tour_package_days`, what online bookings take in `tour_places`. Pure, safe
 * for the browser.
 */

export const MAX_PLACES = 999;

export type Places = { adults: number; children: number };

/** How many days a tour lasts: "5 Days / 4 Nights" → 5; a day trip or a few hours → 1. */
export function tourDays(duration: { type: string; label: string }): number {
  return duration.type === "multi" ? Math.min(Math.max(Number(/(\d+)\s*days?/i.exec(duration.label)?.[1]) || 1, 1), 60) : 1;
}

/** What the booking form knows of a tour's package: free places per filled date, capped (many and more look the same). */
export type PublicPlaces = { days: Record<string, Places> };

/** This many left, or fewer, is said on the form. */
export const FEW_PLACES = 3;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Why these people can't book the date, in words for the customer. `free` null: the date isn't filled in. */
export function placesProblem(free: Places | null, need: Places): string | null {
  if (!free) return "Online booking isn't open for this date. Please send us a query for this date.";
  if (free.adults <= 0) return "Sold out on this date. Choose another date, or send us a query for this date.";
  if (need.adults > free.adults) return `Only ${plural(free.adults, "place", "places")} left for travellers on this date, and you need ${need.adults}. Choose another date or a smaller group, or send us a query.`;
  if (need.children > free.children)
    return free.children <= 0
      ? "No places for kids on this date. Choose another date, or send us a query for this date."
      : `Only ${plural(free.children, "place", "places")} left for kids on this date, and you need ${need.children}. Choose another date or a smaller group, or send us a query.`;
  return null;
}

/* ------------------------------------------------------------------ The office's date view */

export type PlacesDay = {
  date: string;
  /** null: not filled in. */
  total: Places | null;
  /** Booked by phone or WhatsApp, typed by the office. */
  offline: Places;
  /** Booked online. */
  booked: Places;
  /** Online bookings not paid yet, among `booked`. */
  waiting: number;
};
export type PlacesBooking = Places & { packageId: string; date: string; ref: string; name: string; waiting: boolean };
export type TourPlacesView = {
  from: string;
  today: string;
  dates: string[];
  /** `until`: the last date filled in; null = never filled, so it takes queries only. */
  packages: { id: string; name: string; until: string | null; days: PlacesDay[] }[];
  /** null: this user may not see bookings. */
  bookings: PlacesBooking[] | null;
};
/** `ask`: dates that already have other numbers; nothing was saved. */
export type FillReply = { saved: number; ask: string[] };
