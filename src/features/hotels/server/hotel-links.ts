import "server-only";
import { getDb } from "@/server/db/prisma";

/**
 * Hotels picked at a package's stop (16 Dec 2026): what tour (and, from phase 4, experience)
 * saves run on their stops. Kept apart from hotels.service.ts so the tours code can use it
 * without the hotels admin.
 */

/** One stop as tours store it: the older typed line, and the picked hotels. */
type Stop = { place: string; names: string; hotels: string[]; similar: boolean };

/** The typed line a tour stop's picked hotels make, for the live site's older code: "Hotel Blue Pine / Sky View Guest House / Similar". */
export const stopLine = (names: readonly string[], similar: boolean) => [...names, ...(similar ? ["Similar"] : [])].join(" / ");

/**
 * Checks every picked hotel exists (field errors keyed by path, e.g.
 * "price.tiers.0.stays.1.hotels"), drops repeats, and rewrites each stop's `names` from its
 * hotels. A stop with no hotels keeps its typed line as it is.
 */
export async function linkStops<S extends Stop>(
  stopLists: readonly { path: string; stops: readonly S[] }[],
  /** How the stop's line is written; a tour's "A / B / Similar" unless given. */
  line: (names: readonly string[], similar: boolean) => string = stopLine,
): Promise<{ ok: true; lists: S[][]; stars: Map<string, number | undefined> } | { ok: false; fields: Record<string, string> }> {
  const slugs = [...new Set(stopLists.flatMap((l) => l.stops.flatMap((s) => s.hotels)))];
  const rows = slugs.length ? await getDb().hotel.findMany({ where: { slug: { in: slugs } }, select: { slug: true, name: true, content: true } }) : [];
  const names = new Map(rows.map((h) => [h.slug, h.name]));
  // Each hotel's stars, for the experiences' older `stars` (the live site's older code shows them).
  const stars = new Map(rows.map((h) => [h.slug, (h.content as { stars?: number } | null)?.stars]));
  const fields: Record<string, string> = {};
  const lists = stopLists.map(({ path, stops }) =>
    stops.map((stop, i) => {
      const hotels = [...new Set(stop.hotels)];
      const missing = hotels.filter((slug) => !names.has(slug));
      if (missing.length) fields[`${path}.${i}.hotels`] = `No hotel “${missing.join("”, “")}” on Admin → Hotels. Remove it and pick another.`;
      return hotels.length ? { ...stop, hotels, names: line(hotels.map((slug) => names.get(slug) ?? slug), stop.similar) } : { ...stop, hotels };
    }),
  );
  return Object.keys(fields).length ? { ok: false, fields } : { ok: true, lists, stars };
}

/** An experience stay's name its picked hotels make, as experiences wrote it: "Hotel Polo Tower or similar". */
export const stayName = (names: readonly string[], similar: boolean) => `${names.join(" / ")}${similar ? " or similar" : ""}`;
