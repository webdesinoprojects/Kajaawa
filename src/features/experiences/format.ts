/** Formatting shared by server and client components of the experience pages. */

const inr = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/** "₹24,600" — Indian digit grouping. */
export const formatInr = (amount: number) => `₹${inr.format(Math.round(amount))}`;

/** A price for display; a tour with no price yet shows "Price on request" instead of ₹0. */
export const formatPrice = (amount: number) => (amount > 0 ? formatInr(amount) : "Price on request");

const monthYear = new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });

/** "Oct 2026" from "2026-10-28". */
export const formatMonthYear = (iso: string) => (iso ? monthYear.format(new Date(`${iso}T00:00:00Z`)) : "");

/** Percentage saved, rounded down so we never overstate a discount. */
export const savingPercent = (price: number, compareAt?: number) =>
  price > 0 && compareAt && compareAt > price ? Math.floor(((compareAt - price) / compareAt) * 100) : 0;

/** "1 rating", "11,479 ratings" (Indian commas: "1,23,456"). */
export const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;

/** The big price on a page's booking card: the same on tours and taxi packages (client request, 28 Dec 2026). */
export const CARD_PRICE = "font-display text-[2rem] leading-none font-bold tracking-[-0.02em] tabular-nums";

/** In place of every booking button on a tour marked "Not available now". */
export const CLOSED_LABEL = "Not available now";
