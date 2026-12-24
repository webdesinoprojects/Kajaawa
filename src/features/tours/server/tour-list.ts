import "server-only";
import { durationTypeOf, lengthGroupOf, type TourType } from "@/content/tours/unified-schema";
import { getLabels, getThemeLists } from "@/features/settings/server/settings.service";
import { getDb } from "@/server/db/prisma";
import type { ListQuery } from "@/server/utils/list-query";
import { NOT_SET, TOUR_FILTER_KEYS, type TourFilterKey, type TourFilterOption, type TourFilterOptions, type TourFilters, type TourSort } from "../tour-list-filters";
import { TOUR_STATUS_LIST, type AdminTourStatus } from "../tours-admin.schema";

/**
 * Finds the tours of the admin list. The few fields the filters need are read for every tour in
 * one small query (never the whole content), then matched here: that also gives the number beside
 * every choice. The caller reads only the shown page's tours in full.
 */

type Facts = {
  id: string;
  slug: string;
  title: string;
  status: string;
  sort_order: number;
  created_at: Date;
  updated_at: Date;
  type: string | null;
  both: unknown;
  destinations: unknown;
  themes: unknown;
  things: unknown;
  labels: unknown;
  length_type: string | null;
  length_label: string | null;
  /** The tour's own "Book online", and its packages' ticks from before 24 Dec 2026. */
  online: unknown;
  package_ticks: unknown;
  priced: boolean;
};

type TypeFilter = TourType | "both";
type FoundTour = Pick<Facts, "id" | "slug" | "title" | "status" | "sort_order" | "created_at" | "updated_at"> & { type: TypeFilter; values: Record<TourFilterKey, string[]> };

export type TourSearch = { query: ListQuery<AdminTourStatus>; type: TypeFilter | null; filters: TourFilters; sort: TourSort };
export type TourSearchResult = {
  /** Every match, in the chosen order. */
  ids: string[];
  /** Destinations and themes of each tour, by name, for its row. */
  tags: Map<string, string[]>;
  /** Counts beside the status tabs and types: with every other filter applied. */
  statuses: Record<string, number>;
  types: Record<TypeFilter | "all", number>;
  options: TourFilterOptions;
};

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const nameFromSlug = (slug: string) => slug.replace(/-/g, " ").replace(/\b[a-z]/g, (c) => c.toUpperCase());

const LENGTHS = [
  { value: "day", label: "A day or less" },
  { value: "short", label: "2–3 days" },
  { value: "long", label: "4 days or more" },
];
const BOOKINGS = [
  { value: "online", label: "Book now" },
  { value: "query", label: "Send query" },
];

export async function findTours({ query, type, filters, sort }: TourSearch): Promise<TourSearchResult> {
  const db = getDb();
  const [rows, places, themeLists, labels] = await Promise.all([
    // Tours saved in the older shape (no `type`) keep their length, booking tick and prices elsewhere.
    db.$queryRaw<Facts[]>`
      select id, slug, title, status::text as status, sort_order, created_at, updated_at,
        content->>'type' as type, content->'bothTypes' as both,
        content->'destinations' as destinations, content->'themes' as themes, content->'thingsThemes' as things, content->'labels' as labels,
        content->'duration'->>'type' as length_type, coalesce(content->'duration'->>'label', content->'duration'->>'value') as length_label,
        coalesce(content->'onlineBooking', content->'price'->'onlineBooking') as online,
        jsonb_path_query_array(content, '$.packages[*].onlineBooking') as package_ticks,
        (jsonb_path_exists(content, '$.packages[*].priceOptions[*].price ? (@ > 0)') or jsonb_path_exists(content, '$.price.tiers[*].amount ? (@ > 0)')) as priced
      from tours`,
    db.destination.findMany({ select: { slug: true, name: true }, orderBy: { name: "asc" } }),
    getThemeLists(),
    getLabels(),
  ]);

  // Every choice, in the order of its own list. A ticked destination with no record still gets one.
  const known = new Map(places.map((p) => [p.slug, p.name]));
  for (const slug of rows.flatMap((r) => strings(r.destinations)).sort()) if (!known.has(slug)) known.set(slug, nameFromSlug(slug));
  const choices: Record<TourFilterKey, Omit<TourFilterOption, "count">[]> = {
    destination: [...known].map(([value, label]) => ({ value, label })),
    theme: [
      ...themeLists.tours.map((t) => ({ value: `tour:${t.id}`, label: t.name, group: "Tour themes" })),
      ...themeLists.experiences.map((t) => ({ value: `things:${t.id}`, label: t.name, group: "Experience themes" })),
    ],
    length: LENGTHS,
    booking: BOOKINGS,
    label: labels.map((l) => ({ value: l.id, label: l.name })),
  };
  const missing: Record<TourFilterKey, string> = { destination: "No destination", theme: "No theme", length: "No length", booking: "", label: "No label" };
  const names = new Map(TOUR_FILTER_KEYS.map((key) => [key, new Map(choices[key].map((c) => [c.value, c.label]))]));

  const tours = rows.map((r): FoundTour => {
    // Ticks of deleted themes and labels don't count, as on the website.
    const only = (key: TourFilterKey, values: string[]) => {
      const kept = values.filter((v) => names.get(key)!.has(v));
      return kept.length ? kept : [NOT_SET];
    };
    const label = r.length_label ?? "";
    const length = lengthGroupOf({ type: r.length_type ?? durationTypeOf(label), label });
    const ticks = Array.isArray(r.package_ticks) ? r.package_ticks : [];
    const queriesOnly = !r.priced || r.online === false || (ticks.length > 0 && ticks.every((t) => t === false));
    return {
      ...r,
      // Marked "Both": under neither type, only under Both (client decision, 21 Dec 2026).
      type: r.both === true ? "both" : r.type === "experience" ? "experience" : "tour",
      values: {
        destination: only("destination", strings(r.destinations)),
        theme: only("theme", [...strings(r.themes).map((t) => `tour:${t}`), ...strings(r.things).map((t) => `things:${t}`)]),
        length: [length ?? NOT_SET],
        booking: [queriesOnly ? "query" : "online"],
        label: only("label", strings(r.labels)),
      },
    };
  });

  const words = query.q.toLowerCase();
  type Test = TourFilterKey | "status" | "type";
  /** Whether a tour passes every filter, but not `except` (whose own choices are being counted). */
  const passes = (t: FoundTour, except?: Test) =>
    (!words || t.title.toLowerCase().includes(words) || t.slug.includes(words)) &&
    (except === "status" || query.status === "all" || t.status === query.status) &&
    (except === "type" || !type || t.type === type) &&
    TOUR_FILTER_KEYS.every((key) => key === except || !filters[key] || t.values[key].includes(filters[key]));

  const found = tours.filter((t) => passes(t));
  const byPlace = (a: FoundTour, b: FoundTour) => a.sort_order - b.sort_order || (a.id < b.id ? -1 : 1);
  const order: Record<TourSort, (a: FoundTour, b: FoundTour) => number> = {
    "": byPlace,
    saved: (a, b) => b.updated_at.getTime() - a.updated_at.getTime() || byPlace(a, b),
    newest: (a, b) => b.created_at.getTime() - a.created_at.getTime() || byPlace(a, b),
    title: (a, b) => a.title.localeCompare(b.title) || byPlace(a, b),
  };

  const forStatus = tours.filter((t) => passes(t, "status"));
  const forType = tours.filter((t) => passes(t, "type"));
  const optionsOf = (key: TourFilterKey): TourFilterOption[] => {
    const pool = tours.filter((t) => passes(t, key));
    const count = (value: string) => pool.filter((t) => t.values[key].includes(value)).length;
    const list = choices[key].map((c) => ({ ...c, count: count(c.value) }));
    // "No destination"… only while some tour has none, or while it is chosen.
    return missing[key] && (filters[key] === NOT_SET || tours.some((t) => t.values[key].includes(NOT_SET))) ? [...list, { value: NOT_SET, label: missing[key], count: count(NOT_SET) }] : list;
  };

  return {
    ids: found.sort(order[sort]).map((t) => t.id),
    tags: new Map(
      found.map((t) => [t.id, [...new Set((["destination", "theme"] as const).flatMap((key) => t.values[key].filter((v) => v !== NOT_SET).map((v) => names.get(key)!.get(v)!)))]]),
    ),
    statuses: { all: forStatus.length, ...Object.fromEntries(TOUR_STATUS_LIST.map((s) => [s, forStatus.filter((t) => t.status === s).length])) },
    types: { all: forType.length, tour: 0, experience: 0, both: 0, ...Object.fromEntries((["tour", "experience", "both"] as const).map((k) => [k, forType.filter((t) => t.type === k).length])) },
    options: Object.fromEntries(TOUR_FILTER_KEYS.map((key) => [key, optionsOf(key)])) as TourFilterOptions,
  };
}
