/**
 * Admin → Cab inventory (stock by city and date, client decisions 21 Dec 2026): a city's normal
 * number of each cab type, the dates that have their own number, and what bookings take, over
 * 14 days. Safe for the browser.
 */

/** How many days the table shows (decision 21 Dec 2026: a 14-day table). */
export const INVENTORY_DAYS = 14;

/** The longest date range one change may cover. */
export const MAX_RANGE_DAYS = 366;

/** The most cabs of a type one city may have. */
export const MAX_CABS = 999;

export type InventoryCity = { id: string; name: string };

/** A cab's extra charges on trips starting in a city, in rupees; 0 = none, not shown to customers. */
export const CHARGE_KEYS = ["extraKm", "extraHour", "waiting", "perExtraDay"] as const;
export type ChargeKey = (typeof CHARGE_KEYS)[number];
export type Charges = Record<ChargeKey, number>;
export const NO_CHARGES: Charges = { extraKm: 0, extraHour: 0, waiting: 0, perExtraDay: 0 };
/** The most one charge may be. */
export const MAX_CHARGE = 100_000;

/** One cab type on one day: its number that day, booked (waiting = held, not paid yet) and free (below 0 = overbooked). */
export type CityDayCab = {
  count: number;
  /** The date has its own number (instead of the normal one). */
  changed: boolean;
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
  normal: number;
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
