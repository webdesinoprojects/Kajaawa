/**
 * The titles of a destination page's itineraries and travel guides rows (16 Dec 2026):
 * the one typed in the destination's editor, else the standard one below. Safe for the
 * browser: the editor shows the same standard titles greyed.
 */
import type { DestinationPostPage } from "@/content/blog/schema";
import type { Destination } from "@/content/destinations/schema";

/** As each page has always named its itineraries row. */
export const postRowStandard = (name: string, page: DestinationPostPage) => ({
  itineraries: page === "experiences" || page === "attractions" ? `Best ${name} travel itineraries` : `${name} travel itineraries`,
  guides: `${name} travel guides`,
});

export function postRowTitles(destination: Pick<Destination, "name" | "postRows" | "attractionsPage">, page: DestinationPostPage) {
  const standard = postRowStandard(destination.name, page);
  const own = destination.postRows[page];
  // The Attractions page's itineraries title was typed under its rows before (14 Dec 2026).
  const legacy = page === "attractions" ? destination.attractionsPage.rows.itineraries : undefined;
  return { itineraries: own.itinerariesTitle || legacy || standard.itineraries, guides: own.guidesTitle || standard.guides };
}
