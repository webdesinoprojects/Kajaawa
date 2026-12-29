/**
 * Experience data model — the contract between content and UI.
 *
 * Today the data comes from sample JSON files (./data); later the admin
 * dashboard/backend will produce exactly this shape, so the UI never changes.
 * Validated at build time (and later at the API boundary).
 */
import { z } from "zod";
import { listingPagesSchema, withListingPages } from "@/content/destinations/listing-pages";
import { dayAttractionsSchema, withVisitedAttractions } from "@/content/tours/schema";

export const experienceImageSchema = z.object({ src: z.string().min(1), alt: z.string() });
const image = experienceImageSchema;

/** The icons of the row under the photos. The last five are the tour cards' include icons (Breakfast, Camping…), so tours can show theirs. */
export const FACT_ICONS = ["cancel", "pay-later", "duration", "guide", "pickup", "confirm", "group", "hotel", "breakfast", "camping", "sightseeing", "activities", "included"] as const;

const stop = z.object({
  /** e.g. "09:00" — optional for flexible schedules. */
  time: z.string().optional(),
  title: z.string().min(1),
  kind: z.enum(["start", "visit", "transfer", "meal", "stay", "end"]),
  /** e.g. "1 hour", "30 min". */
  duration: z.string().optional(),
  /** Short tags such as "Guided", "Photo stop", "Entry included". */
  tags: z.array(z.string()).default([]),
  text: z.string().optional(),
  image: image.optional(),
});
export type ItineraryStop = z.infer<typeof stop>;

/** A package's day; `attractions` as on a tour's day (`dayAttractionsSchema`, 16 Dec 2026). */
const day = z.object({ title: z.string().min(1), stops: z.array(stop).min(1), attractions: dayAttractionsSchema });

/** Every package's days: each package has its own day plan. */
export const experienceDays = (raw: Record<string, unknown>) =>
  (Array.isArray(raw.packages) ? raw.packages : []).flatMap((p) => {
    const days = p && typeof p === "object" ? (p as { itinerary?: unknown }).itinerary : undefined;
    return Array.isArray(days) ? days : [];
  });
export type ItineraryDay = z.infer<typeof day>;

/**
 * One stay of a package. Since 16 Dec 2026 it picks hotels from Admin → Hotels (`hotels`: their
 * slugs, in order, with "or similar" when `similar`), like a tour's stop, so their photos show
 * on the page; `nights` stays here.
 *
 * `name`, `stars` and the photos are the older typed stay. `name` is what a stay shows until
 * hotels are picked; on every save of a stay with hotels, `name` and `stars` are rewritten from
 * them and the photos dropped (the hotels have their own), because the live site's older code
 * reads only these (TODO.md).
 */
const hotel = z.object({
  place: z.string(),
  name: z.string().default(""),
  stars: z.number().int().min(1).max(5).optional(),
  nights: z.number().int().min(1).optional(),
  /** Cover photo. More photos go in `images`; all of them open in the lightbox. */
  image: image.optional(),
  images: z.array(image).default([]),
  hotels: z.array(z.string().regex(/^[a-z0-9-]+$/)).max(10, "At most 10 hotels in one stay.").default([]),
  similar: z.boolean().default(true),
});
export type PackageHotel = z.infer<typeof hotel>;

const priceOption = z.object({
  id: z.string().min(1),
  /** e.g. "2 people", "8 – 15 people". */
  label: z.string().min(1),
  /** How many travellers one unit covers (for the summary). */
  guests: z
    .object({ min: z.number().int().min(1), max: z.number().int().min(1) })
    .refine((g) => g.min <= g.max, { message: "“At least” can’t be more than “at most”." }),
  /** Price for one unit of this option, in INR. */
  /** 0 or left empty = "Price on request". */
  price: z.number().nonnegative().default(0),
  /** Optional "was" price for a discount display. */
  compareAt: z.number().nonnegative().optional(),
  /**
   * Per-person packages: whose price this is, so the booking form's Adults and Children
   * boxes know what to charge. Left empty: worked out from the label ("Adult…", "Child…").
   */
  who: z.enum(["adult", "child"]).optional(),
  /** "Price per person, by group size" with Children pay = own price: each child's price in a group of this size, in INR. */
  childPrice: z.number().nonnegative().optional(),
});
export type PriceOption = z.infer<typeof priceOption>;

/** "Price per cab" (client request, 24 Dec 2026): the cab a package is priced by. */
export const CABS_DEFAULT_MAX = 5;
const packageCab = z.object({
  /** How many people one cab takes, children too. Needed when the package is priced per cab. */
  seats: z.number().int().min(1).max(60).optional(),
  /** The most cabs one online booking can have; bigger groups are asked to send an enquiry. */
  max: z.number().int().min(1).max(20).default(CABS_DEFAULT_MAX),
  /** e.g. "Swift Dzire, Etios or similar". */
  models: z.string().trim().max(120).optional(),
  photo: image.optional(),
});

/**
 * A package priced per cab keeps one price row, the price of one cab, covering 1 person to a
 * full cab; its label and range are filled in here, as its form doesn't show them. Any other
 * package has no `cab`, so boxes left over from trying "Price per cab" can't stop a save.
 */
function withCabRow(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const p = raw as { pricingMode?: unknown; cab?: { seats?: unknown }; priceOptions?: unknown };
  if (p.pricingMode !== "per-cab") return "cab" in p ? { ...p, cab: undefined } : raw;
  const row = Array.isArray(p.priceOptions) ? (p.priceOptions[0] as object | undefined) : undefined;
  if (!row) return raw;
  const seats = typeof p.cab?.seats === "number" && p.cab.seats >= 1 ? p.cab.seats : 1;
  return { ...p, cab: p.cab ?? {}, priceOptions: [{ ...row, label: "Cab", guests: { min: 1, max: seats }, who: undefined, childPrice: undefined }] };
}

export const experiencePackageSchema = z.preprocess(withCabRow, z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  /** Small ribbon such as "30% off" or "Most popular". */
  tag: z.string().optional(),
  summary: z.string().optional(),
  /** Facts shown on the package's card (the first three), e.g. "Free cancellation (24 hours notice)". */
  chips: z.array(z.string()).default([]),
  /**
   * "group": the visitor sets one traveller count and the option whose guest range
   *   covers it is the price (private car / group brackets).
   * "per-unit": the visitor sets a count per option and the total is the sum (adult/child seats).
   * "per-person-by-size": like "group" (one traveller count picks the option whose guest range
   *   covers it), but the option's price is per person, so the total is price × travellers
   *   (client request, 21 Dec 2026: e.g. 1 person ₹1,000 each, 2 people ₹900 each).
   * "per-cab": the one price is for a whole cab of `cab.seats` people; a bigger group takes as
   *   many cabs as it needs, up to `cab.max` (client request, 24 Dec 2026).
   */
  pricingMode: z.enum(["group", "per-unit", "per-person-by-size", "per-cab"]).default("group"),
  cab: packageCab.optional(),
  /**
   * "per-person-by-size" only: what children pay (client request, 21 Dec 2026). "adult": the
   * same per-person rate; "free": nothing; "own": each row's child price. Children always count
   * towards the group size that picks the row.
   */
  childPricing: z.enum(["adult", "free", "own"]).default("adult"),
  /**
   * Show the "Group size" step (02) on the page. Off: no count is asked there; a group-priced
   * package uses its cheapest bracket, a per-person one asks the numbers in its booking form
   * (client request: per-person packages too, 19 Dec 2026).
   */
  askGroupSize: z.boolean().default(true),
  /**
   * Per-person packages: the most travellers the Group size counter goes to and online booking
   * takes, of adults and of children (client request, 19 Dec 2026). Was fixed at 15 for all.
   */
  maxTravellers: z.number().int().min(1).max(100).default(15),
  /** The Group size step's own words and tiles (client request, 19 Dec 2026); empty = the standard ones. */
  /** Its heading; empty = "Group size". */
  groupSizeTitle: z.string().trim().max(60).optional(),
  /** The counter's label; empty = "Travellers". */
  travellersLabel: z.string().trim().max(30).optional(),
  /** Per-person packages: which "N people" price tiles show; none set = 1, 2, 3 and 4; an empty list = no tiles. */
  peopleTiles: z.array(z.number().int().min(1).max(100)).max(8).optional(),
  priceOptions: z.array(priceOption).min(1),
  /** Off: the button says "Send query". Not edited per package since 24 Dec 2026: the page fills it from the tour's own switch (tour-as-experience.ts). */
  onlineBooking: z.boolean().default(true),
  /** The tour's inventory item it uses (`inventory`, 29 Dec 2026); unset or removed = no limit. */
  stockItem: z.string().max(60).optional(),
  itinerary: z.array(day).min(1),
  hotels: z.array(hotel).default([]),
}).superRefine((p, ctx) => {
  if (p.pricingMode === "per-cab" && !p.cab?.seats) ctx.addIssue({ code: "custom", path: ["cab", "seats"], message: "Enter how many people one cab takes." });
  const ids = new Set<string>();
  p.priceOptions.forEach((o, i) => {
    if (ids.has(o.id)) ctx.addIssue({ code: "custom", path: ["priceOptions", i, "id"], message: `Duplicate price option id "${o.id}"` });
    ids.add(o.id);
  });
  // Group brackets must not overlap, or one group size would match two prices.
  if (p.pricingMode !== "per-unit") {
    const sorted = [...p.priceOptions].sort((a, b) => a.guests.min - b.guests.min);
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const cur = sorted[i];
      if (prev && cur && cur.guests.min <= prev.guests.max) {
        ctx.addIssue({ code: "custom", path: ["priceOptions"], message: `Group ranges overlap: "${prev.label}" and "${cur.label}"` });
      }
    }
  }
}));
export type ExperiencePackage = z.infer<typeof experiencePackageSchema>;

const review = z.object({
  name: z.string().min(1),
  country: z.string().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  rating: z.number().int().min(1).max(5),
  text: z.string().min(1),
  /** Which package the reviewer booked (display only). */
  packageName: z.string().optional(),
  reply: z.object({ date: z.string(), text: z.string() }).optional(),
});
export type Review = z.infer<typeof review>;

/**
 * A link in a link block: the page it opens, picked by search. On the website it shows that page's
 * current title (client decision, 18 Dec 2026); `label` is the text once typed by hand, kept but not shown.
 */
export const linkBlockLinkSchema = z.object({ label: z.string().default(""), href: z.string().min(1, "Pick the page this link opens.") });
const link = linkBlockLinkSchema;

const age = z.number().int("Whole years only").min(0).max(17, "At most 17");
/**
 * The ages that count as a kid in the booking form (client request, 25 Dec 2026), set in the
 * tour's Settings → Kids' ages. Younger than `from` go free and aren't booked; older than `to`
 * are adults. Kids pay the package's child price or, with none, the adult price.
 */
export const kidsAgeSchema = z
  .object({ from: age.optional(), to: age.optional() })
  .superRefine((k, ctx) => {
    if (k.from !== undefined && k.to !== undefined && k.to < k.from) ctx.addIssue({ code: "custom", path: ["to"], message: "Can't be younger than the first age." });
  });
export type KidsAge = z.infer<typeof kidsAgeSchema>;

export const experienceSchema = z.preprocess((raw) => withVisitedAttractions(withListingPages(raw, "things"), experienceDays), z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1),
  seo: z.object({ title: z.string().min(1), description: z.string().min(1), image: image.optional() }),
  location: z.object({ name: z.string(), region: z.string(), href: z.string().optional() }),
  categories: z.array(z.string()).default([]),
  /**
   * Label ids (Admin → Labels): "popular", "recommended", "top-rated"… They put the
   * experience in destination sections, and a label with its badge on shows on its cards
   * (this replaced the free-text badge).
   */
  labels: z.array(z.string().regex(/^[a-z0-9-]+$/)).max(50).default([]),
  /**
   * Where this experience shows (decided 14 Dec 2026): the destinations (by address) whose
   * Things to do page lists it, and its themes (ids from the experience list, Admin → Themes)
   * for their filter chips. A theme deleted from the list is ignored here, as with labels.
   */
  destinations: z.array(z.string().regex(/^[a-z0-9-]+$/)).max(50).default([]),
  /**
   * The one destination in the page's breadcrumb (user's decision, 15 Dec 2026). Used only
   * while it is ticked above and published; otherwise the first ticked one is used.
   */
  mainDestination: z.string().regex(/^[a-z0-9-]+$/).optional(),
  themes: z.array(z.string().regex(/^[a-z0-9-]+$/)).max(30).default([]),
  /**
   * Its themes on the Tours page, ids from the tour list (Admin → Themes, 15 Dec 2026):
   * used only while `pages` includes that page. `themes` above are experience themes, for
   * the Things to do page.
   */
  toursThemes: z.array(z.string().regex(/^[a-z0-9-]+$/)).max(30).default([]),
  /**
   * Which pages of each ticked destination list it: any mix of its Tours, Things to do and
   * Attractions pages, at least one (user's decisions, 16 Dec 2026; listing-pages.ts). A new
   * experience starts on the Things to do page. One saved earlier gets them from `showOn`.
   */
  pages: listingPagesSchema,
  /**
   * The older choice (Tours page, Things to do page or both), kept in step with `pages` for
   * the live site's older code only; nothing here reads it (TODO.md: remove after deploy).
   */
  showOn: z.enum(["tours", "things", "both"]).default("things"),
  duration: z.object({ type: z.enum(["multi", "day", "hourly"]), label: z.string().min(1) }),
  rating: z.object({
    average: z.number().min(0).max(5),
    count: z.number().int().nonnegative(),
    breakdown: z.array(z.object({ label: z.string(), score: z.number().min(0).max(5) })).default([]),
  }),
  gallery: z.array(image).min(1),
  facts: z.array(z.object({ icon: z.enum(FACT_ICONS), title: z.string(), text: z.string() })).default([]),
  summary: z.string().min(1),
  highlights: z.array(z.string()).default([]),
  description: z.array(z.string()).default([]),
  includes: z.array(z.string()).default([]),
  excludes: z.array(z.string()).default([]),
  notSuitableFor: z.array(z.string()).default([]),
  importantInfo: z.array(z.object({ title: z.string(), items: z.array(z.string()).min(1) })).default([]),
  meetingPoint: z.object({ title: z.string(), text: z.string() }).optional(),
  packages: z
    .array(experiencePackageSchema)
    .min(1)
    .refine((list) => new Set(list.map((p) => p.id)).size === list.length, { message: "Package ids must be unique" }),
  kidsAge: kidsAgeSchema.optional(),
  reviews: z.array(review).default([]),
  /** Every attraction any package's days pick, once each (`withVisitedAttractions`; never edited directly). */
  attractions: z.array(z.string()).default([]),
  faqs: z.array(z.object({ question: z.string(), answer: z.string() })).default([]),
  related: z.array(z.string()).default([]),
  /** The heading over `related` (client request, 18 Dec 2026); empty = "You might also like". */
  relatedTitle: z.string().trim().max(120, "At most 120 characters").optional(),
  /** SEO link blocks at the bottom ("Things to do in…", "Top destinations", …). */
  tagGroups: z.array(z.object({ title: z.string().min(1), links: z.array(link).min(1) })).default([]),
}));
export type Experience = z.infer<typeof experienceSchema>;

/** What listing cards need. */
export type ExperienceCard = Pick<Experience, "slug" | "title" | "location" | "duration" | "rating"> & {
  /** The first of its labels with a badge (Admin → Labels), if any. */
  badge?: string;
  image: Experience["gallery"][number];
  fromPrice: number;
  fromUnit: "per person" | "per group" | "per cab";
  compareAt?: number;
};
