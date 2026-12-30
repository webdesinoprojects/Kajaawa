/**
 * Cab content data model: the contract between the database, the admin and the cab pages.
 *
 * - A cab route page (/cars/<slug>/) is stored in the `cab_pages` table as `content`
 *   (everything in `cabPageSchema` except the slug).
 * - The /cars/ page itself (`cabIndexSchema`) and the cab booking form's options
 *   (`cabFormSchema`) are single records in `content_settings`, under the keys in
 *   `CAB_SETTING_KEYS`.
 *
 * Zod checks each of them on every admin save, in the import script, and again on
 * every read. Safe for the browser (the admin editor uses it too).
 */
import { z } from "zod";
import { linkSectionsSchema } from "@/content/links/link-sections";
import { TOUR_SLUG_PATTERN } from "@/content/tours/schema";
import { addedBlockSchema, addedSectionsSchema, checkAddedBlocks } from "@/content/sections/schema";
import { inlineRun, link } from "./inline-run";
import { CAB_SLUG_PATTERN } from "./slugs";
import { CAB_TYPE_IDS } from "./types";

const cabSlug = z.string().max(120).regex(CAB_SLUG_PATTERN, "Use lower-case letters, numbers and dashes only.");
const tourSlug = z.string().min(1).max(120).regex(TOUR_SLUG_PATTERN, "Use lower-case letters, numbers and dashes only.");

export type CabInlineRun = z.infer<typeof inlineRun>;

const span = z.number().int().min(1).max(20).optional();
const cell = z.object({ text: z.string().max(1000), colSpan: span, rowSpan: span });
export type CabTableCell = z.infer<typeof cell>;

/** One block of the page's article, in order. */
const block = z.discriminatedUnion("type", [
  /** Level 2 or 3 (the page's own h1 is `title`). */
  z.object({ type: z.literal("heading"), level: z.number().int().min(2).max(4), text: z.string().trim().min(1).max(300) }),
  z.object({ type: z.literal("p"), content: z.array(inlineRun) }),
  z.object({ type: z.literal("list"), ordered: z.boolean(), items: z.array(z.array(inlineRun)) }),
  z.object({
    type: z.literal("table"),
    caption: z.string().max(300).optional(),
    head: z.array(z.array(cell)),
    rows: z.array(z.array(cell)),
  }),
  z.object({ type: z.literal("image"), src: z.string().min(1).max(500), alt: z.string().max(300), caption: z.string().max(300).optional() }),
  z.object({
    type: z.literal("faq"),
    items: z.array(z.object({ question: z.string().trim().min(1).max(500), answer: z.array(inlineRun) })),
  }),
  z.object({
    type: z.literal("links"),
    title: z.string().max(200).optional(),
    items: z.array(z.object({ label: z.string().trim().min(1).max(200), href: link })),
  }),
  /**
   * A rail of tour cards, by tour slug, in order. Each card's title, photo, duration and
   * price come from the tour itself, so a card can't disagree with its page (the old
   * site's "cards" block held copies). Unpublished tours are left out on the website.
   */
  z.object({ type: z.literal("tours"), title: z.string().max(200).optional(), slugs: z.array(tourSlug).max(24) }),
  /** A section staff added between two headings (30 Dec 2026): cards for any pages, or text with a photo. */
  addedBlockSchema,
  /** "Popular routes": columns of stop names. */
  z.object({
    type: z.literal("routes"),
    columns: z.array(z.object({ title: z.string().max(200), stops: z.array(z.string().max(200)) })),
  }),
  /** Numbered sample trips with their days. */
  z.object({
    type: z.literal("trips"),
    items: z.array(
      z.object({
        number: z.string().max(20),
        title: z.string().max(300),
        duration: z.string().max(100),
        days: z.array(z.object({ marker: z.string().max(60), title: z.string().max(300), text: z.string().max(5000) })),
        route: z.object({ label: z.string().max(100), text: z.string().max(1000) }).optional(),
      }),
    ),
  }),
]);
export type CabBlock = z.infer<typeof block>;
export const CAB_BLOCK_TYPES = [
  "heading",
  "p",
  "list",
  "table",
  "image",
  "faq",
  "links",
  "tours",
  "added",
  "routes",
  "trips",
] as const satisfies readonly CabBlock["type"][];

/** What every cab page and the /cars/ page have in common. */
const pageFields = {
  seo: z.object({
    title: z.string().trim().min(1).max(200),
    description: z.string().max(500),
    /** Share photo; empty/null uses the hero photo. */
    ogImage: z.string().max(500).nullable().optional(),
  }),
  /** The page's h1, shown in the hero and the breadcrumb. */
  title: z.string().trim().min(1).max(200),
  /** Hero photo, also the link-preview photo; null shows the plain hero. */
  heroImage: z.string().max(500).nullable(),
  blocks: z.array(block),
  /** Sections staff added between the page's own (30 Dec 2026); their places: features/cabs/cab-slots.ts. */
  added: addedSectionsSchema,
  /**
   * The link sections at the end of the page (29 Dec 2026). Absent: the page wasn't saved
   * since; its links are still the last blocks (link-sections.ts).
   */
  linkSections: linkSectionsSchema.optional(),
  /** The "Our Taxi Service" strip above the footer (21 Dec 2026). Unset = shown, as before. */
  taxiLinks: z.boolean().optional(),
};

/** A tour can be in the same rail only once; the article has a limit of added sections too. */
function checkBlocks(blocks: CabBlock[], ctx: z.RefinementCtx): void {
  checkAddedBlocks(blocks, ctx);
  blocks.forEach((b, i) => {
    if (b.type !== "tours") return;
    const seen = new Set<string>();
    b.slugs.forEach((slug, j) => {
      if (seen.has(slug)) ctx.addIssue({ code: "custom", path: ["blocks", i, "slugs", j], message: "Already in the list." });
      seen.add(slug);
    });
  });
}

/** A cab route page: /cars/<slug>/. */
export const cabPageSchema = z
  .object({
    slug: cabSlug,
    ...pageFields,
    /**
     * The starting price on this page's cards (destination cab cards), in rupees. Only
     * used when the cab price list has no price for the page (a shared cab, a tempo
     * traveller by the hour…); otherwise the cards read the price list (fare-engine.ts cardFare).
     */
    cardFare: z.number().int().positive().max(10_000_000).optional(),
    /**
     * The older single cab type (one of the six fixed ones), for the live site's older code only;
     * since 17 Dec 2026 nothing here reads or edits it: see `cabTypes`. Empty = the older code
     * works it out from Cab fares (code since removed). TODO.md: remove after deploy.
     */
    cabType: z.enum(CAB_TYPE_IDS).optional(),
    /**
     * Where this cab page shows (decided 17 Dec 2026): the destinations (by address) whose Cabs
     * page lists it as a card, and its trip types (`cabTypes`: ids from the Trip types list, Admin → Themes)
     * for their filter chips, like a tour's destinations and themes. A destination or type
     * that no longer exists is dropped quietly on every save. Before, a destination's "places"
     * picked the page by its trip (the live site's older code still does).
     */
    destinations: z.array(z.string().regex(/^[a-z0-9-]+$/)).max(50).default([]),
    cabTypes: z.array(z.string().regex(/^[a-z0-9-]+$/)).max(30).default([]),
    /**
     * The cab locations this page shows under (client request, 19 Dec 2026): ids from the
     * /cars/ page's own list (`cabIndexSchema.cabLocations`), like a taxi package's locations. On
     * /cars/ each location lists its cab pages, and a cab page's "More cabs in …" shows the
     * others of its locations. A location that no longer exists comes off quietly on save.
     */
    locations: z.array(z.string().regex(/^[a-z0-9-]+$/)).max(20).default([]),
  })
  .superRefine((page, ctx) => checkBlocks(page.blocks, ctx));
export type CabPage = z.infer<typeof cabPageSchema>;

/** The standard titles of the four booking sections under the /cars/ fares (cabs-overview.tsx). */
export const CARS_SECTION_TITLES = { outstation: "Popular outstation routes", packages: "Sightseeing taxi packages", transfers: "Airport transfers", hourly: "Hourly rentals" } as const;
export type CarsSectionKey = keyof typeof CARS_SECTION_TITLES;

const sectionTitle = z.string().trim().max(120, "At most 120 characters.").optional();

/** The standard title of the /cars/ locations section. */
export const CARS_LOCATIONS_TITLE = "Cabs by location";

/** A cab location id ("shillong"): what cab pages store when they tick it. Never changes once saved. */
export const CAB_LOCATION_ID = /^[a-z0-9-]+$/;

/** One cab location on /cars/ (19 Dec 2026): its tile's name and photo. A new one gets its id from its name on save. */
const cabLocation = z.object({
  id: z.string().regex(CAB_LOCATION_ID).max(60).or(z.literal("")),
  name: z.string().trim().min(1, "Type the location's name.").max(60, "At most 60 characters."),
  image: z.string().max(500).nullable().optional(),
});
export type CabLocation = z.infer<typeof cabLocation>;

/** Locations typed in the admin without an id get one from their name, unique in the list. */
function withLocationIds(value: unknown) {
  if (!value || typeof value !== "object" || !Array.isArray((value as { cabLocations?: unknown }).cabLocations)) return value;
  const list = (value as { cabLocations: unknown[] }).cabLocations;
  const taken = new Set(list.flatMap((l) => (l && typeof l === "object" && typeof (l as { id?: unknown }).id === "string" && (l as { id: string }).id ? [(l as { id: string }).id] : [])));
  return {
    ...value,
    cabLocations: list.map((l) => {
      if (!l || typeof l !== "object" || ((l as { id?: unknown }).id && typeof (l as { id?: unknown }).id === "string")) return l;
      const base =
        String((l as { name?: unknown }).name ?? "")
          .toLowerCase()
          .normalize("NFKD")
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 50) || "location";
      let id = base;
      for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
      taken.add(id);
      return { ...l, id };
    }),
  };
}

/** The /cars/ page. */
export const cabIndexSchema = z.preprocess(withLocationIds, z
  .object({
    ...pageFields,
    /**
     * The cab locations (client request, 19 Dec 2026), in the order of their tiles on /cars/.
     * Cab pages tick them; a location no cab page ticks shows no tile.
     */
    cabLocations: z
      .array(cabLocation)
      .max(40)
      .default([])
      .refine((list) => new Set(list.map((l) => l.name.toLowerCase())).size === list.length, "Two locations have the same name."),
    /** The locations section's own title; empty = the standard one. */
    locationsTitle: sectionTitle,
    /** Its own titles for the four booking sections (client request, 19 Dec 2026); empty = the standard one. */
    sectionTitles: z.object({ outstation: sectionTitle, packages: sectionTitle, transfers: sectionTitle, hourly: sectionTitle }).optional(),
  })
  .superRefine((page, ctx) => checkBlocks(page.blocks, ctx)));
export type CabIndexPage = z.infer<typeof cabIndexSchema>;

/**
 * One drop-down of the cab booking form. Each option may appear once. `max` is the
 * column size of the saved enquiry (prisma/schema.prisma, `CabEnquiry`).
 */
const choice = (max: number) =>
  z.object({
    placeholder: z.string().max(100),
    options: z
      .array(z.string().trim().min(1).max(max))
      .min(1)
      .max(500)
      .superRefine((options, ctx) => {
        const seen = new Set<string>();
        options.forEach((o, i) => {
          if (seen.has(o)) ctx.addIssue({ code: "custom", path: [i], message: "Already in the list." });
          seen.add(o);
        });
      }),
  });

/**
 * The cab booking form, the same on every cab page. The cab enquiry check
 * (`makeCabEnquirySchema`) only accepts values from these options.
 */
export const cabFormSchema = z.object({
  pickup: choice(100),
  drop: choice(100),
  /** "08:15 AM" (India time). */
  time: choice(8),
  vehicle: choice(100),
  /** "+91". */
  countryCodes: z.array(z.string().regex(/^\+\d{1,4}$/, 'Like "+91".')).min(1).max(300),
  placeholders: z.object({
    date: z.string().max(100),
    name: z.string().max(100),
    email: z.string().max(100),
    phone: z.string().max(100),
  }),
  submitLabel: z.string().trim().min(1).max(60),
  honeypotLabel: z.string().max(100),
  dateRule: z.object({
    minDaysFromToday: z.number().int().min(0).max(365),
    maxYearsAhead: z.number().int().min(1).max(5),
    submitFormat: z.string().max(40),
  }),
});
export type CabForm = z.infer<typeof cabFormSchema>;

/** Keys of the cab records in `content_settings`. */
export const CAB_SETTING_KEYS = { index: "cabs.index", form: "cabs.form" } as const;
