/**
 * Admin → Cab inventory (20 Dec 2026): every trip that has its own cab stock, as the Set stock
 * screen lists it. Safe for the browser.
 */

/** The filter buttons, in screen order: a route one way or round trip, an airport direction, a package, an hourly city. */
export const INVENTORY_KINDS = [
  { id: "oneway", label: "One way" },
  { id: "round", label: "Round trip" },
  { id: "from", label: "From airport" },
  { id: "to", label: "To airport" },
  { id: "package", label: "Taxi packages" },
  { id: "hourly", label: "Hourly" },
] as const;
export type InventoryKind = (typeof INVENTORY_KINDS)[number]["id"];

/** One cab a trip has a price for, with how many of it the trip has (0 = sold out). */
export type InventoryCab = { key: string; name: string; hidden: boolean; count: number };

/** One trip's stock: "Guwahati → Shillong" · One way. */
export type InventoryTrip = {
  /** Its stock's stored name (stock-pools.ts). */
  pool: string;
  kind: InventoryKind;
  title: string;
  /** "One way", "From the airport", "Taxi package · starts in Shillong"… */
  detail: string;
  /** A draft taxi package (not on the website yet). */
  draft: boolean;
  /** The cabs it has a price for, in Cab types order. */
  cabs: InventoryCab[];
  /** The destinations (addresses) whose Cabs page lists it, for the destination filter. */
  destinations: string[];
};

export type InventoryList = { trips: InventoryTrip[]; canEdit: boolean };

/** One booking that takes a cab on the day shown. Only sent to staff who can open Cab enquiries & bookings. */
export type DayBooking = { ref: string; name: string; cab: string; pickupDate: string; pickupTime: string; waiting: boolean };

/** A cab on the day shown: its count, how many are booked (waiting = held, not paid yet), and free (below 0 = overbooked). */
export type DayCab = InventoryCab & { booked: number; waiting: number; free: number };

export type DayTrip = Omit<InventoryTrip, "cabs"> & { cabs: DayCab[]; booked: number; bookings: DayBooking[] | null };

/** Admin → Cab inventory → All stock for one day (20 Dec 2026; replaced Cab fares → Availability). */
export type StockDay = {
  /** YYYY-MM-DD. */
  date: string;
  today: string;
  trips: DayTrip[];
  /** Destinations some trip is listed on, A–Z. */
  destinations: { slug: string; name: string }[];
  canSeeBookings: boolean;
  canEdit: boolean;
};
