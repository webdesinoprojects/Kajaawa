/**
 * Tour data model: the contract between the database, the admin and the tour pages.
 *
 * A tour is stored in the `tours` table as `content` (everything below except the
 * slug). Zod checks it on every admin save, in the import script, and again on every
 * read. Safe for the browser (the admin editor uses it too).
 *
 * Prices are text, copied from the old site ("38,750", "1000/-"). They become numbers
 * when tours can be booked online.
 */
import { z } from "zod";

export const TOUR_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const tourSlug = z.string().min(1).max(120).regex(TOUR_SLUG_PATTERN, "Use lower-case letters, numbers and dashes only.");

/** Links inside tour text: our own pages, web pages, phone and email. Nothing else (no `javascript:`). */
const link = z
  .string()
  .min(1)
  .max(2000)
  .refine((href) => /^(?:\/|#|https?:\/\/|mailto:|tel:)/i.test(href), "Start the link with /, https://, mailto: or tel:.");

const image = z.object({ src: z.string().min(1).max(500), alt: z.string().max(300) });
export type TourImage = z.infer<typeof image>;

/** A piece of text in a paragraph, list item or FAQ answer, optionally bold or a link. */
const inlineRun = z.object({ text: z.string(), bold: z.boolean().optional(), href: link.optional() });
export type InlineRun = z.infer<typeof inlineRun>;

/** One block of free text: what the block editor edits. */
const block = z.discriminatedUnion("type", [
  z.object({ type: z.literal("p"), content: z.array(inlineRun) }),
  z.object({ type: z.literal("list"), items: z.array(z.array(inlineRun)) }),
  /** "Places Covered: Shillong Outskirts". */
  z.object({ type: z.literal("fact"), label: z.string().max(200), value: z.string().max(1000) }),
  z.object({ type: z.literal("label"), text: z.string().max(300) }),
  z.object({ type: z.literal("heading"), text: z.string().max(300) }),
  z.object({
    type: z.literal("table"),
    caption: z.string().max(300).optional(),
    head: z.array(z.string().max(300)),
    rows: z.array(z.array(z.string().max(1000))),
  }),
]);
export type ContentBlock = z.infer<typeof block>;
export const CONTENT_BLOCK_TYPES = ["p", "list", "fact", "label", "heading", "table"] as const satisfies readonly ContentBlock["type"][];

/** A section of free text. The title may be empty (it then continues the section above). */
const genericSection = z.object({ kind: z.literal("generic"), title: z.string().max(200), blocks: z.array(block) });
export type GenericSection = z.infer<typeof genericSection>;

const itineraryDay = z.object({
  title: z.string().max(300).optional(),
  items: z.array(z.string().max(2000)),
  notes: z.array(z.string().max(2000)),
});
export type ItineraryDay = z.infer<typeof itineraryDay>;

/** Where the package stays at one stop: { place: "Shillong", names: "Hotel Blue Pine / Similar" }. */
const stay = z.object({ place: z.string().max(200), names: z.string().max(1000) });
export type TourStay = z.infer<typeof stay>;

/**
 * One package: { name: "Standard", amount: 38750, unit: "per person", stays: […] }, in
 * whole rupees (a number since 9 Dec 2026, so tours can be paid online). null = not
 * priced yet (the page shows it as a package to ask about). `formatAmount()` writes the
 * amount as "38,750". Each package has its own hotels; the day plan is the tour's one
 * itinerary, shown in every package. Bookings name a package by its place in this list.
 */
const priceTier = z.object({
  name: z.string().max(100).optional(),
  /** A few words on this package's card ("Tent stay with dinner and breakfast"). */
  description: z.string().max(300).optional(),
  amount: z.number({ error: "Enter the price as a number." }).int("Whole rupees only.").min(1, "Enter a price above 0.").max(10_000_000, "That price looks too high.").nullable(),
  unit: z.string().max(100),
  /** The hotels of this package, one per stop. */
  stays: z.array(stay).default([]),
});
export type PriceTier = z.infer<typeof priceTier>;

const rupees = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
/** 38750 → "38,750" (Indian grouping, without the ₹ sign). */
export const formatAmount = (amount: number) => rupees.format(amount);

const travellerMax = z.number().int().min(1).max(100).nullable();

/**
 * Turns a tour saved before 12 Dec 2026 (and the old site's tour files) into today's
 * shape. Then the page's parts were one reorderable list (`main`: includes, highlights,
 * itinerary, hotels and free text) plus `policies`, and hotels were a separate list
 * joined to the prices by name. Now (client decisions, 12 Dec 2026):
 * - highlights, overview and itinerary are fields of their own;
 * - each package (price) carries its own hotels: matched by name, else by position when
 *   the counts agree, else a single hotel list goes to every package; hotels with no
 *   price become packages to ask about;
 * - the other free-text sections and the policies are one "Good to know" list (an
 *   untitled section continues the one before it);
 * - the "Package Includes" section is dropped: the card's icons show on the page (its
 *   words fill the card's icons when the card has none).
 * Data already in today's shape is returned unchanged. Pure, safe for the browser.
 */
export function upgradeTour(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || !Array.isArray((raw as { main?: unknown }).main)) return raw;
  type Generic = { kind: "generic"; title: string; blocks: unknown[] };
  type Section = { kind: string; title?: string; items?: string[]; days?: unknown[]; tiers?: { name: string; stays: unknown[] }[]; blocks?: unknown[] };
  const { main, policies, ...rest } = raw as Record<string, unknown> & { main: Section[]; policies?: Generic[] };
  const key = (s: string | undefined) => (s ?? "").trim().toLowerCase();

  // Free text: an untitled section continues the one before it.
  const generic: Generic[] = [];
  for (const s of main) {
    if (s.kind !== "generic") continue;
    const prev = generic.at(-1);
    if (!s.title?.trim() && prev) prev.blocks = [...prev.blocks, ...(s.blocks ?? [])];
    else generic.push({ kind: "generic", title: s.title ?? "", blocks: [...(s.blocks ?? [])] });
  }
  const overview = generic.find((g) => /overview/i.test(g.title)) ?? generic[0];

  const price = { ...((rest.price as Record<string, unknown>) ?? {}) } as { tiers?: Record<string, unknown>[] };
  const tiers = (price.tiers ?? []).map((t) => ({ ...t }));
  // On some old pages the first hotel group lost its name ("Standard") and took its first
  // stay as the name instead ("Shillong: Hotel Blue Pine/ Similar"): put the stay back.
  const rawHotels = main.find((s) => s.kind === "hotels")?.tiers ?? [];
  const named = new Set(rawHotels.map((h) => key(h.name)));
  const hotels = rawHotels.map((h) => {
    const lost = /^([^:]{2,40}):\s*(.+)$/.exec(h.name);
    if (!lost || tiersHaveName(key(h.name))) return h;
    return { name: named.has("standard") ? "Package" : "Standard", stays: [{ place: lost[1]!.trim(), names: lost[2]!.trim() }, ...h.stays] };
  });
  function tiersHaveName(name: string) {
    return ((price.tiers ?? []) as { name?: string }[]).some((t) => key(t.name) === name);
  }
  if (hotels.length && tiers.length) {
    // By name first; the groups left over go to the packages left over, in order (all of
    // them when the counts agree); a single group goes to every package.
    const used = new Set<number>();
    const pickOf = tiers.map((t) => {
      const i = hotels.findIndex((h, n) => !used.has(n) && key(h.name) === key(t.name as string));
      if (i >= 0) used.add(i);
      return i;
    });
    const spare = hotels.map((_, n) => n).filter((n) => !used.has(n));
    tiers.forEach((t, i) => {
      let pick = pickOf[i]!;
      if (pick < 0 && hotels.length === 1) pick = 0;
      else if (pick < 0 && spare.length) pick = spare.shift()!;
      t.stays = pick >= 0 ? hotels[pick]!.stays : [];
    });
  } else if (hotels.length) {
    for (const h of hotels) tiers.push({ name: h.name, amount: null, unit: "per person", stays: h.stays });
  }

  const card = { ...((rest.card as Record<string, unknown>) ?? {}) } as { includes?: string[] };
  const includeWords = main.find((s) => s.kind === "includes")?.items ?? [];
  if (!card.includes?.length && includeWords.length) card.includes = includeWords.slice(0, 12);

  return {
    ...rest,
    card,
    price: { ...price, tiers },
    highlights: main.filter((s) => s.kind === "highlights").flatMap((s) => s.items ?? []),
    overview: overview?.blocks ?? [],
    itinerary: main.find((s) => s.kind === "itinerary")?.days ?? [],
    goodToKnow: [...generic.filter((g) => g !== overview), ...(policies ?? [])],
  };
}

export const tourSchema = z.preprocess(
  upgradeTour,
  z
  .object({
    slug: tourSlug,
    seo: z.object({
      title: z.string().min(1).max(200),
      description: z.string().max(500),
      /** Share image; null uses the site default. */
      ogImage: z.string().max(500).nullable(),
    }),
    title: z.string().trim().min(1).max(200),
    /** { label: "Duration", value: "5 Days / 4 Nights" }; null hides it. */
    duration: z.object({ label: z.string().max(100), value: z.string().max(100) }).nullable(),
    gallery: z.array(image),
    /** Overview: the numbered list under the intro summary (`card.summary`). */
    highlights: z.array(z.string().max(1000)).default([]),
    /** Overview: the text under the highlights. */
    overview: z.array(block).default([]),
    /** The day plan, shown inside every package. */
    itinerary: z.array(itineraryDay).default([]),
    /** The packages ("Standard", "Deluxe"…). The first priced one is the "Starting from" price on the cards. */
    price: z.object({
      tiers: z.array(priceTier),
      /** Off: the page takes enquiries only (no "Book online"); for custom tours quoted by hand. */
      onlineBooking: z.boolean().default(true),
    }),
    inclusions: z
      .object({
        included: z.array(z.string().max(1000)),
        excluded: z.array(z.string().max(1000)),
      })
      .nullable(),
    /** "Good to know": headed notes (getting there, cancellation, payment…), in order. */
    goodToKnow: z.array(genericSection).default([]),
    faq: z
      .object({
        items: z.array(z.object({ question: z.string().min(1).max(500), answer: z.array(inlineRun) })),
      })
      .nullable(),
    reviews: z
      .object({
        items: z.array(
          z.object({ name: z.string().min(1).max(100), rating: z.number().int().min(0).max(5), text: z.string().max(5000) }),
        ),
      })
      .nullable(),
    /** Label ids (Admin → Labels): "popular", "recommended"… Put the tour in destination sections and badges on its cards. */
    labels: z.array(z.string().regex(/^[a-z0-9-]+$/)).max(50).default([]),
    /**
     * Where this tour shows (decided 14 Dec 2026): the destinations (by address) whose Tours
     * page lists it, and its themes (ids from the tour list, Admin → Themes) for their filter
     * chips. A theme deleted from the list is ignored here, as with labels.
     */
    destinations: z.array(z.string().regex(/^[a-z0-9-]+$/)).max(50).default([]),
    /**
     * The one destination in the page's breadcrumb (user's decision, 15 Dec 2026). Used only
     * while it is ticked above and published; otherwise the first ticked one is used.
     */
    mainDestination: z.string().regex(/^[a-z0-9-]+$/).optional(),
    themes: z.array(z.string().regex(/^[a-z0-9-]+$/)).max(30).default([]),
    /**
     * Its themes on the Things to do page, ids from the experience list (Admin → Themes,
     * 15 Dec 2026): used only while `showOn` includes that page. `themes` above are tour
     * themes, for the Tours page and its theme pages.
     */
    thingsThemes: z.array(z.string().regex(/^[a-z0-9-]+$/)).max(30).default([]),
    /**
     * Which page of each ticked destination lists it: its Tours page, its Things to do page,
     * or both (user's decision, 14 Dec 2026). A new tour starts on the Tours page.
     */
    showOn: z.enum(["tours", "things", "both"]).default("tours"),
    /** The enquiry form on the page. */
    enquiry: z.object({ formTitle: z.string().max(200), adultsMax: travellerMax, childrenMax: travellerMax }),
    /**
     * The tour's card on /tours/ and in other tours' suggestions. Title, duration and
     * price come from the tour itself, so the card always matches the page.
     */
    card: z.object({
      /** Card photo; null shows a placeholder. */
      image: z.string().max(500).nullable(),
      /** Short words under the title: "Breakfast", "Sightseeing"… */
      includes: z.array(z.string().min(1).max(60)).max(12),
      /** The stops, on the big cards of the package list pages: "Shillong (1N) Cherrapunji (1N)". */
      route: z.string().trim().min(1).max(200).optional(),
      /** A few sentences, on the big cards of the package list pages. */
      summary: z.string().trim().min(1).max(1500).optional(),
      /**
       * The tour's star rating, typed by hand ("★ 4.8 (126)"), shown on its cards and at
       * the top of its page (client decision, 12 Dec 2026: one rating everywhere). The
       * reviews list on the page doesn't change it. Absent = no stars.
       */
      rating: z
        .object({
          average: z.number({ error: "Enter the stars as a number." }).min(0, "From 0 to 5.").max(5, "From 0 to 5."),
          count: z.number({ error: "Enter a whole number." }).int("Whole numbers only.").min(0, "0 or more."),
        })
        .optional(),
    }),
    /** "Suggested Tour Packages": other tours, by slug, in order. Null hides the section. */
    related: z
      .object({
        title: z.string().max(200),
        slugs: z.array(tourSlug).max(24),
      })
      .nullable(),
  })
  .superRefine((tour, ctx) => {
    if (!tour.related) return;
    const seen = new Set<string>();
    tour.related.slugs.forEach((slug, i) => {
      if (slug === tour.slug) ctx.addIssue({ code: "custom", path: ["related", "slugs", i], message: "A tour can't suggest itself." });
      else if (seen.has(slug)) ctx.addIssue({ code: "custom", path: ["related", "slugs", i], message: "Already in the list." });
      seen.add(slug);
    });
  }),
);
export type Tour = z.infer<typeof tourSchema>;
