/**
 * Attractions ("Double Decker Root Bridge", "Nohkalikai Falls"…): places to visit, each
 * with its own page at /destinations/<destination>/attractions/<slug>/.
 *
 * Since 16 Dec 2026 each attraction is its own record (the `attractions` table, the files
 * in src/content/attractions/data/), edited on Admin → Attractions like a tour, instead of
 * living inside its destination. Decided then:
 * - an attraction belongs to exactly one destination. Changed on 1 Jan 2027 (client request): it
 *   ticks several ("Shillong", "Meghalaya", "India"), which can change later; one of them is its
 *   main one, for its breadcrumb and the other places on its page. Its address never changes: new
 *   ones have no destination in it, and an earlier one's main destination (in its address) is fixed;
 * - its address (slug) is unique across every destination;
 * - a new one starts as a draft.
 *
 * `attractionItemSchema` is the attraction as a destination stored it, and still stores a
 * copy of it until this work is deployed: the live site's older code reads attractions
 * from inside the destination (TODO.md). Safe for the browser (the admin form checks with
 * it too).
 */
import { addedSectionsSchema } from "@/content/sections/schema";
import { z } from "zod";
import { attractionPagesSchema } from "@/content/destinations/listing-pages";

const SLUG = /^[a-z0-9-]+$/;
const image = z.object({ src: z.string().min(1), alt: z.string() });

/** One attraction, as its destination's page shows it (and as a destination stores a copy). */
export const attractionItemSchema = z.object({
  name: z.string().min(1),
  place: z.string(),
  text: z.string().min(1),
  image,
  /** More photos for the card's gallery (the cover `image` comes first). */
  images: z.array(image).default([]),
  /**
   * The older "Route stops that reach it", matched against tour routes before 16 Dec 2026. Since
   * then the tours and experiences that visit it are the ones whose itinerary days pick it, and
   * nothing here reads this or edits it. Kept only because the live site's older code reads it
   * (at least one) from the destination's copy, which fills it with the place when empty
   * (attractions.copy.ts). Remove with that copy after deploy (TODO.md).
   */
  stops: z.array(z.string()).default([]),
  /** Its own page's address (`attractionPath`). */
  slug: z.string().regex(SLUG),
  /** The destination its page belongs to, filled in on the website's read: another destination that lists it links there. */
  home: z.string().optional(),
  /** The attraction page's details (sample until the admin fills them). */
  details: z
    .object({
      about: z.array(z.string()).min(1),
      timings: z.string().optional(),
      entry: z.string().optional(),
      bestTime: z.string().optional(),
      duration: z.string().optional(),
      fromShillong: z.string().optional(),
      tips: z.array(z.string()).default([]),
    })
    .optional(),
  /** Attraction themes: ids from the shared attraction list (Admin → Themes, 15 Dec 2026). */
  themes: z.array(z.string()).default([]),
  /** Label ids (Admin → Labels): "Top attractions" shows the ones with the label the destination chose. */
  labels: z.array(z.string().regex(SLUG)).max(50).default([]),
  /**
   * Which of its destination's pages show it (16 Dec 2026): always the Attractions page, and
   * the Tours and Things to do pages when ticked (their "Top attractions" row; listing-pages.ts).
   */
  pages: attractionPagesSchema,
});
export type AttractionItem = z.infer<typeof attractionItemSchema>;

/**
 * An attraction record: the fields above plus the destinations it belongs to (by
 * address). The `attractions` table keeps `slug` and the main `destination` as columns and
 * the rest as `content`; a file in src/content/attractions/data/ holds all of it.
 */
export const attractionSchema = attractionItemSchema.extend({
  /** Its main destination; empty in the form = the first ticked one (`mainDestinationOf`). */
  destination: z.string().regex(/^[a-z0-9-]*$/, "Choose the destination.").max(120).default(""),
  /** Every destination that lists it, the main one included. Not in records saved before 1 Jan 2027 (`storedAttraction`). */
  destinations: z.array(z.string().regex(SLUG).max(120)).max(50).default([]),
  /**
   * Custom title for the "Tours and experiences that visit …" section on its page; empty =
   * automatic (`attractionVisitTitle`). Not part of the destination's copy.
   */
  visitTitle: z.string().trim().max(120, "At most 120 characters.").optional(),
  /**
   * The order of "Tours and experiences that visit …" on its page (client decision, 16 Dec
   * 2026): "tour:<slug>" / "experience:<slug>", arranged in its editor. Which ones show is
   * decided by the tours' and experiences' itinerary days picking it, never here: one listed
   * here that no longer picks it is ignored, and one that picks it but isn't listed yet comes
   * after the arranged ones. Not part of the destination's copy.
   */
  visitOrder: z.array(z.string().regex(/^(?:tour|experience):[a-z0-9-]+$/)).max(500).default([]),
  /** Sections staff added between the page's own (30 Dec 2026); their places: features/attractions/attraction-slots.ts. Not part of the destination's copy. */
  added: addedSectionsSchema,
  /**
   * What Google shows for its page (decided 16 Dec 2026), each optional: empty = automatic,
   * as before: "<name>, <place>: Timings, Entry Fee & Tours", the first "About" paragraph
   * (else the short text), and the cover photo. Not part of the destination's copy.
   */
  seo: z
    .object({
      title: z.string().trim().max(120, "At most 120 characters.").optional(),
      description: z.string().trim().max(300, "At most 300 characters.").optional(),
      image: image.optional(),
    })
    .default({}),
});

/** The automatic heading for the visiting tours/experiences rail on an attraction's page. */
export const attractionVisitTitle = (a: Pick<AttractionItem, "name">) => `Tours and experiences that visit ${a.name}`;

/** The automatic Google title of an attraction's page, used while its own is empty. */
export const attractionSeoTitle = (a: Pick<AttractionItem, "name" | "place">) => `${a.name}${a.place ? `, ${a.place}` : ""}: Timings, Entry Fee & Tours`;

/** The automatic Google description: the first "About" paragraph, else the short text. */
export const attractionSeoDescription = (a: Pick<AttractionItem, "details" | "text">) => a.details?.about[0] ?? a.text;
export type Attraction = z.infer<typeof attractionSchema>;

/** The chosen main destination while it is ticked, else the first ticked one; "" when none is. */
export const mainDestinationOf = (a: Pick<Attraction, "destination" | "destinations">) => (a.destinations.includes(a.destination) ? a.destination : (a.destinations[0] ?? ""));

/** A table row as an attraction, not checked yet. One saved before 1 Jan 2027 has only its main destination. */
export function storedAttraction(row: { slug: string; destinationSlug: string; content: unknown }): Record<string, unknown> {
  const content = (row.content ?? {}) as Record<string, unknown>;
  const ticked = Array.isArray(content.destinations) && content.destinations.length ? content.destinations : row.destinationSlug ? [row.destinationSlug] : []; // a draft may have none yet
  return { ...content, slug: row.slug, destination: row.destinationSlug, destinations: ticked };
}
