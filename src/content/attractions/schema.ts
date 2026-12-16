/**
 * Attractions ("Double Decker Root Bridge", "Nohkalikai Falls"…): places to visit, each
 * with its own page at /destinations/<destination>/attractions/<slug>/.
 *
 * Since 16 Dec 2026 each attraction is its own record (the `attractions` table, the files
 * in src/content/attractions/data/), edited on Admin → Attractions like a tour, instead of
 * living inside its destination. Decided then:
 * - an attraction belongs to exactly one destination, fixed after its first save (its
 *   address contains the destination);
 * - its address (slug) is unique across every destination;
 * - a new one starts as a draft.
 *
 * `attractionItemSchema` is the attraction as a destination stored it, and still stores a
 * copy of it until this work is deployed: the live site's older code reads attractions
 * from inside the destination (TODO.md). Safe for the browser (the admin form checks with
 * it too).
 */
import { z } from "zod";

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
  /** Route stops that reach it; "show tours that visit it" matches these against each tour's route. */
  stops: z.array(z.string()).min(1),
  /** Its own page: /destinations/<destination>/attractions/<slug>/. */
  slug: z.string().regex(SLUG),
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
});
export type AttractionItem = z.infer<typeof attractionItemSchema>;

/**
 * An attraction record: the fields above plus the one destination it belongs to (by
 * address). The `attractions` table keeps `slug` and `destination` as columns and the
 * rest as `content`; a file in src/content/attractions/data/ holds all of it.
 */
export const attractionSchema = attractionItemSchema.extend({
  destination: z.string().regex(SLUG, "Choose the destination.").max(120),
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

/** The automatic Google title of an attraction's page, used while its own is empty. */
export const attractionSeoTitle = (a: Pick<AttractionItem, "name" | "place">) => `${a.name}${a.place ? `, ${a.place}` : ""}: Timings, Entry Fee & Tours`;

/** The automatic Google description: the first "About" paragraph, else the short text. */
export const attractionSeoDescription = (a: Pick<AttractionItem, "details" | "text">) => a.details?.about[0] ?? a.text;
export type Attraction = z.infer<typeof attractionSchema>;
