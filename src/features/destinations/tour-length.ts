/**
 * Theme pages' wording, and the tour lists' length filter ("A day or less", "2–3 days", "4 days or more"), shared by
 * a destination's Tours page and its theme pages. On a theme page the picked lengths are
 * in the address: `?length=2-3-days`, several comma-separated (decided 15 Dec 2026).
 * Safe for the browser.
 */
import type { DestinationListing } from "@/content/destinations/schema";
import type { Duration } from "./components/filter-sheet";

export const DURATIONS: readonly Duration[] = ["day", "short", "long"];

export const DURATION_LABEL: Record<Duration, string> = { day: "A day or less", short: "2–3 days", long: "4 days or more" };

/** How each length is written in the address. */
const DURATION_PARAM: Record<Duration, string> = { day: "1-day", short: "2-3-days", long: "4-days-plus" };

/** null: the tour's duration can't be read, so it only shows without a length filter. */
export const durationOf = (l: DestinationListing): Duration | null => (l.days === null ? null : l.days <= 1 ? "day" : l.days <= 3 ? "short" : "long");

/** The `length` value for these lengths ("2-3-days,4-days-plus"), in the filter's order; "" for none. */
export const lengthParam = (picked: readonly Duration[]) =>
  DURATIONS.filter((d) => picked.includes(d))
    .map((d) => DURATION_PARAM[d])
    .join(",");

/** The lengths in a `length` value; unknown words are ignored. */
export function parseLengthParam(value: string | null): Duration[] {
  const words = new Set((value ?? "").split(",").map((w) => w.trim().toLowerCase()));
  return DURATIONS.filter((d) => words.has(DURATION_PARAM[d]));
}

/**
 * How a theme reads in a sentence ("57 family tours"): its "Page title wording"
 * (Admin → Themes) as typed, else its name in small letters. Decided 15 Dec 2026.
 */
export const phraseOf = (theme: { label: string; wording?: string }) => theme.wording || theme.label.toLowerCase();
