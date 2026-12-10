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

/** e.g. "Standard": the hotels used at each stop. */
const hotelTier = z.object({
  name: z.string().max(100),
  stays: z.array(z.object({ place: z.string().max(200), names: z.string().max(1000) })),
});
export type HotelTier = z.infer<typeof hotelTier>;

/** The page's main sections, in order. */
const mainSection = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("includes"), title: z.string().max(200), items: z.array(z.string().max(200)) }),
  z.object({ kind: z.literal("highlights"), title: z.string().max(200), items: z.array(z.string().max(1000)) }),
  z.object({ kind: z.literal("itinerary"), title: z.string().max(200), days: z.array(itineraryDay) }),
  z.object({ kind: z.literal("hotels"), title: z.string().max(200), tiers: z.array(hotelTier) }),
  genericSection,
]);
export type MainSection = z.infer<typeof mainSection>;
export const MAIN_SECTION_KINDS = ["includes", "highlights", "itinerary", "hotels", "generic"] as const satisfies readonly MainSection["kind"][];

/**
 * One price: { name: "Standard", amount: 38750, unit: "per person" }, in whole rupees
 * (a number since 9 Dec 2026, so tours can be paid online). null = not priced yet; it
 * isn't shown. `formatAmount()` writes it as "38,750".
 */
const priceTier = z.object({
  name: z.string().max(100).optional(),
  amount: z.number({ error: "Enter the price as a number." }).int("Whole rupees only.").min(1, "Enter a price above 0.").max(10_000_000, "That price looks too high.").nullable(),
  unit: z.string().max(100),
});
export type PriceTier = z.infer<typeof priceTier>;

const rupees = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
/** 38750 → "38,750" (Indian grouping, without the ₹ sign). */
export const formatAmount = (amount: number) => rupees.format(amount);

const travellerMax = z.number().int().min(1).max(100).nullable();

export const tourSchema = z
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
    main: z.array(mainSection),
    /** The first tier is the "Starting from" price on the tour's card. */
    price: z.object({
      tiers: z.array(priceTier),
      note: z.string().max(500).optional(),
      /** Button text; empty uses the site default. */
      enquireLabel: z.string().max(60).optional(),
      /** Off: the page takes enquiries only (no "Book online"); for custom tours quoted by hand. */
      onlineBooking: z.boolean().default(true),
    }),
    inclusions: z
      .object({
        includedLabel: z.string().max(100),
        excludedLabel: z.string().max(100),
        included: z.array(z.string().max(1000)),
        excluded: z.array(z.string().max(1000)),
      })
      .nullable(),
    policies: z.array(genericSection),
    faq: z
      .object({
        title: z.string().max(200),
        items: z.array(z.object({ question: z.string().min(1).max(500), answer: z.array(inlineRun) })),
      })
      .nullable(),
    reviews: z
      .object({
        title: z.string().max(200),
        items: z.array(
          z.object({ name: z.string().min(1).max(100), rating: z.number().int().min(0).max(5), text: z.string().max(5000) }),
        ),
      })
      .nullable(),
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
  });
export type Tour = z.infer<typeof tourSchema>;
