/**
 * Tour inventory (client request, 29 Dec 2026): what a tour can run out of, e.g. 10 camping
 * tents. Each tour has its own items (never shared between tours); a package uses at most one, and
 * packages using the same item share its number, so six packages can't sell the same 10 tents six
 * times. No items, or a package using none: no limit, as before.
 *
 * The item is in the tour's content (`inventory`, `packages[].stockItem`); other numbers on some
 * dates and bookings made outside the website are in `tour_stock_days`, what online bookings hold
 * in `tour_holds`. Pure, safe for the browser.
 */
import { z } from "zod";
import { shiftIsoDate } from "@/ui/business-date";

export const MAX_STOCK = 999;

const whole = (message: string) => z.number({ error: message }).int("Whole numbers only.");

export const stockItemSchema = z.object({
  id: z.string().min(1).max(60),
  name: z.string().trim().min(1, "Enter a name, e.g. “Camping tent”.").max(60),
  /** How many there are every day, unless a date has its own number. */
  count: whole("Enter how many there are.").min(0).max(MAX_STOCK),
  /** People (kids too) one of them takes. */
  sleeps: whole("Enter how many people one takes.").min(1, "At least 1.").max(100),
  /** Nights (or days) one booking keeps it; unset = the trip's nights, at least one. */
  nights: whole("Enter a number.").min(1, "At least 1.").max(60).optional(),
});
export type StockItem = z.infer<typeof stockItemSchema>;

type TourWithStock = { inventory?: StockItem[]; packages: readonly { id: string; stockItem?: string }[]; duration: { type: string; label: string } };

/** The item a package uses, or null (none, or one that was removed). */
export function stockItemOf(tour: Pick<TourWithStock, "inventory">, pkg: { stockItem?: string }): StockItem | null {
  return (pkg.stockItem && tour.inventory?.find((i) => i.id === pkg.stockItem)) || null;
}

/** 5 people in tents for 2 → 3. */
export const unitsFor = (item: Pick<StockItem, "sleeps">, people: number) => Math.ceil(people / item.sleeps);

/** How many days a tour lasts: "5 Days / 4 Nights" → 5; a day trip or a few hours → 1. */
export function tourDays(duration: { type: string; label: string }): number {
  return duration.type === "multi" ? Math.min(Math.max(Number(/(\d+)\s*days?/i.exec(duration.label)?.[1]) || 1, 1), 60) : 1;
}

/** Nights a booking keeps the item: a 2 Days / 1 Night trip keeps its tent one night, so new guests can have it the next day. */
export const stockNights = (item: Pick<StockItem, "nights">, duration: { type: string; label: string }) => item.nights ?? Math.max(1, tourDays(duration) - 1);

export const stockDates = (from: string, nights: number) => Array.from({ length: nights }, (_, i) => shiftIsoDate(from, { days: i }));

/** What the booking form knows: free numbers per date, capped (`plenty` and more look the same). */
export type PublicStock = { name: string; sleeps: number; nights: number; plenty: number; /** Free on every date not in `days`. */ base: number; days: Record<string, number> };

/** Free for a booking starting on `date`: the lowest of its nights. */
export const freeFrom = (stock: PublicStock, date: string) => Math.min(...stockDates(date, stock.nights).map((d) => stock.days[d] ?? stock.base));

/** Fewer than this many left is said on the form. */
export const FEW_STOCK = 3;

/** Why this many can't be booked, in words for the customer. */
export function stockProblem(item: { name: string; sleeps: number }, free: number, people: number): string | null {
  const need = unitsFor(item, people);
  if (need <= free) return null;
  if (free <= 0) return `${item.name}: sold out on this date. Please choose another date.`;
  return `${item.name}: only ${free} left on this date, and ${people} ${people === 1 ? "person needs" : "people need"} ${need}. Choose another date or a smaller group.`;
}

/* ------------------------------------------------------------------ The office's date view */

export type StockDay = { date: string; /** Its own number on this date; null = the everyday one. */ own: number | null; total: number; offline: number; booked: number; /** Of `booked`, not paid yet. */ waiting: number; free: number };
export type StockBooking = { itemId: string; date: string; ref: string; name: string; qty: number; people: number; waiting: boolean };
export type TourStockView = {
  from: string;
  today: string;
  dates: string[];
  items: { id: string; name: string; count: number; days: StockDay[] }[];
  /** null: this user may not see bookings. */
  bookings: StockBooking[] | null;
};
