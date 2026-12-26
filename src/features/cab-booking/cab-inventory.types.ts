/**
 * Admin → Cab inventory (stock by city and date, client decisions 21 Dec 2026): a city's
 * number of each cab type on each date (dates only since 26 Dec 2026: no everyday number), and what
 * bookings take, over 14 days. Safe for the browser.
 */

/** How many days the table shows (decision 21 Dec 2026: a 14-day table). */
export const INVENTORY_DAYS = 14;

/** The longest date range one change may cover. */
export const MAX_RANGE_DAYS = 366;

/** The warning comes this many days before customers could pick a date with no cabs filled in… */
export const WARN_EXTRA_DAYS = 14;
/** …counting at most this many days of open bookings (else a year ahead would warn all year). */
export const WARN_MAX_WINDOW = 90;

/** Cabs whose filled dates end soon or have ended, soonest first. `daysAhead`: how far ahead customers can book. */
export type RunningOut = { cabs: { cityId: string; city: string; cab: string; last: string; ended: boolean }[]; daysAhead: number };

/** A range that already has other numbers on some dates: staff choose to replace or keep them. */
export type DatesReply = { saved: number; ask: string[] };

/** The most cabs of a type one city may have. */
export const MAX_CABS = 999;

export type InventoryCity = { id: string; name: string };

/** A named place in a city (26 Dec 2026). `uses`: how many fares, packages and pages have it. */
export type InventoryPlace = { id: string; name: string; airport: boolean; uses: number };

type Option = { value: string; label: string };
/** What the place pickers offer: every city and location, the airports, the cities. */
export type PlaceOptions = { places: Option[]; airports: Option[]; cities: Option[] };
/** The same for a page's Cabs search form, with the trips (from, to) and cities that have a fare. */
export type BoxPlaces = PlaceOptions & { fares: { routes: [string, string][]; pickups: [string, string][]; drops: [string, string][]; hourly: string[] } };

/** A cab's extra charges on trips starting in a city, in rupees; 0 = none, not shown to customers. */
export const CHARGE_KEYS = ["extraKm", "extraHour", "waiting"] as const;
export type ChargeKey = (typeof CHARGE_KEYS)[number];
export type Charges = Record<ChargeKey, number>;
export const NO_CHARGES: Charges = { extraKm: 0, extraHour: 0, waiting: 0 };
/** The most one charge may be. */
export const MAX_CHARGE = 100_000;

/** One cab type on one day: its number that day, booked (waiting = held, not paid yet) and free (below 0 = overbooked). */
export type CityDayCab = {
  count: number;
  /** Someone filled this date in (false: nobody did, so it counts as 0). */
  filled: boolean;
  booked: number;
  waiting: number;
  free: number;
};

/** One row of the table. */
export type CityCabRow = {
  key: string;
  name: string;
  /** Left off the website (Cab types → Show on the website off). */
  hidden: boolean;
  /** The last filled date before the first gap from today on (or the last one there was); null = never filled. */
  until: string | null;
  /** One per day shown, in order. */
  days: CityDayCab[];
};

/** A booking that takes one of the city's cabs on a day shown. Only for staff who can open Cab enquiries & bookings. */
export type CityBooking = {
  ref: string;
  name: string;
  /** The cab type key. */
  cab: string;
  /** The day it takes the cab (YYYY-MM-DD). */
  date: string;
  trip: string;
  pickupDate: string;
  pickupTime: string;
  waiting: boolean;
};

export type CityStock = {
  /** Every city, A–Z. */
  cities: InventoryCity[];
  /** The city shown; null when there are none yet. */
  city: InventoryCity | null;
  /** Its locations, A–Z. */
  places: InventoryPlace[];
  /** First day shown and today (YYYY-MM-DD). */
  from: string;
  today: string;
  days: string[];
  cabs: CityCabRow[];
  /** Every city's extra charges, city id → cab type key (cities and cabs with none are left out). Null without Cab fares access: they are prices. */
  charges: Record<string, Record<string, Charges>> | null;
  canEditCharges: boolean;
  /** Null without Cab enquiries & bookings access. */
  bookings: CityBooking[] | null;
  /** Start places with no city's name in them: trips from them only show Send query. */
  noCity: string[];
  canEdit: boolean;
};
