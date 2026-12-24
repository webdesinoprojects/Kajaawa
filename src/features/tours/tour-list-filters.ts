/**
 * The admin Tours list's own filters (client request, 24 Dec 2026), beside type, status and
 * search: destination, theme, length, booking and label, and the order. Kept in the address
 * (?destination=meghalaya&theme=tour:honeymoon), so a filtered list can be bookmarked and the
 * browser's Back returns to it. Safe for the browser.
 */

/** Tours with nothing ticked: "No destination", "No theme"… */
export const NOT_SET = "none";

export const TOUR_FILTER_KEYS = ["destination", "theme", "length", "booking", "label"] as const;
export type TourFilterKey = (typeof TOUR_FILTER_KEYS)[number];
/** What is chosen in each; "" = everything. A theme is "tour:<id>" or "things:<id>": the two lists are separate. */
export type TourFilters = Record<TourFilterKey, string>;

export const TOUR_FILTER_LABELS: Record<TourFilterKey, string> = { destination: "Destination", theme: "Theme", length: "Length", booking: "Booking", label: "Label" };

export const TOUR_SORTS = [
  { value: "", label: "Website order" },
  { value: "saved", label: "Last saved first" },
  { value: "newest", label: "Newest first" },
  { value: "title", label: "Title A–Z" },
] as const;
export type TourSort = (typeof TOUR_SORTS)[number]["value"];

/** One choice of a filter, with how many tours it would show beside the other filters chosen. */
export type TourFilterOption = { value: string; label: string; count: number; group?: string };
export type TourFilterOptions = Record<TourFilterKey, TourFilterOption[]>;

type Params = Record<string, string | string[] | undefined>;
const VALUE = /^[a-z0-9:-]{1,120}$/;

/** Reads the filters from the address; anything odd counts as not chosen. */
export function parseTourFilters(params: Params): { filters: TourFilters; sort: TourSort } {
  const one = (key: string) => {
    const raw = params[key];
    const value = (Array.isArray(raw) ? raw[0] : raw) ?? "";
    return VALUE.test(value) ? value : "";
  };
  const sort = one("sort");
  return {
    filters: { destination: one("destination"), theme: one("theme"), length: one("length"), booking: one("booking"), label: one("label") },
    sort: TOUR_SORTS.find((s) => s.value === sort)?.value ?? "",
  };
}
