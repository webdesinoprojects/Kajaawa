import { addedSectionsSchema } from "@/content/sections/schema";
import { z } from "zod";
import type { ListingPage } from "./listing-pages";
import type { DestinationSection } from "./slugs";
import { POPULAR, RECOMMENDED, TOP_RATED } from "../labels/schema";
import { HEADING_KEYS, type HeadingKey } from "./headings";
import { attractionItemSchema } from "../attractions/schema";
import { DESTINATION_POST_PAGES } from "../blog/schema";

const image = z.object({ src: z.string().min(1), alt: z.string() });

/** A theme chip ("Waterfalls", "Honeymoon", …). Tours, experiences, attractions and cabs each have their own list. */
const category = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  label: z.string().min(1),
});

const SLUG = /^[a-z0-9-]+$/;

/**
 * One card on the destination's pages (tour or thing to do), as the website shows it:
 * built when the destination is read, from the picked tour or experience
 * (destinations.service.ts). Not stored.
 */
export type DestinationListing = {
  /** Unique on the page: "tour:<slug>" or "experience:<slug>". */
  id: string;
  kind: "tour" | "experience";
  slug: string;
  /** The tour's or experience's own page. */
  href: string;
  title: string;
  summary: string;
  /** First photo is the cover; the rest are the card's mini gallery. At least one. */
  images: { src: string; alt: string }[];
  /** Whole days; 1 also for a few hours. null = the duration can't be read (no length filter). */
  days: number | null;
  durationLabel: string;
  /** Places covered, in order ("Shillong", "Cherrapunji", …). */
  route: string[];
  rating: { average: number; count: number };
  /** `from` 0 = "Price on request". */
  price: { from: number; compareAt?: number; unit: string };
  badge?: string;
  /** The tour's or experience's themes (ids from Admin → Themes), for the Tours page's chips. */
  categories: string[];
  /** Things to do themes (ids from `experienceThemes`). */
  experienceThemes: string[];
  /** Label ids of the tour or experience (only labels still in the list). */
  labels: string[];
  /** Carries the label the destination chose for its "Top tours" section. */
  popular: boolean;
  /** The destination pages it ticks ("Show on", 16 Dec 2026): Tours, Things to do, Attractions. */
  pages: ListingPage[];
};

/**
 * An attraction as the destination stores it. Since 16 Dec 2026 attractions are their own
 * records (src/content/attractions/schema.ts, the `attractions` table); the destination
 * keeps this copy until that work is deployed, for the live site's older code (TODO.md).
 */
const attraction = attractionItemSchema;

/**
 * A cab route picked for the hub. It opens the real /cars/<slug>/ page, and everything
 * the card shows is read from there each time (getHubCabs): the title and photo from
 * the cab page, the price from the cab price list (or the page's own card price when
 * the list has none). Only the pick and its themes are stored here. Records saved
 * before this kept their own photo and fare; those are dropped when read.
 */
const hubCab = z.object({
  /** A cab page (/cars/<slug>/). Checked against the real pages when saved (destination-references.ts). */
  slug: z.string().regex(/^[a-z0-9-]+$/),
  /** Cab themes (ids from `cabThemes`). */
  themes: z.array(z.string()).default([]),
});

const hubReview = z.object({
  name: z.string().min(1),
  from: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  rating: z.number().int().min(1).max(5),
  /** Which tour they took (display only). */
  tour: z.string(),
  text: z.string().min(1),
});

/** The travel information's three tab titles as standard (empty in the admin = these). */
export const TRAVEL_TAB_TITLES = { bestTime: "Best time to visit", reach: "How to reach", weather: "Weather" } as const;
const tabTitle = z.string().trim().max(40, "At most 40 characters").optional();

const travelInfo = z.object({
  /** Each tab's own title (client request, 15 Dec 2026); empty = TRAVEL_TAB_TITLES. */
  tabTitles: z.object({ bestTime: tabTitle, reach: tabTitle, weather: tabTitle }).optional(),
  bestTime: z.object({
    summary: z.string().min(1),
    seasons: z.array(z.object({ name: z.string(), months: z.string(), text: z.string(), verdict: z.enum(["best", "good", "wet"]) })).min(1),
  }),
  reach: z.array(z.object({ mode: z.enum(["air", "rail", "road"]), title: z.string(), text: z.string() })).min(1),
  weather: z.object({
    note: z.string(),
    /** Twelve months, January first. Temperatures in °C, rain in mm. */
    months: z.array(z.object({ month: z.string(), high: z.number(), low: z.number(), rain: z.number().nonnegative() })).length(12),
  }),
});

/**
 * An Explore link: the page it opens, picked by search. On the website it shows that page's current
 * title (client decision, 18 Dec 2026); `label` is the text once typed by hand, kept but not shown.
 */
const link = z.object({ label: z.string().default(""), href: z.string().min(1, "Pick the page this link opens.") });

const faq = z.object({ question: z.string().min(1), answer: z.string().min(1) });
const callbackBox = z.object({ title: z.string(), text: z.string(), cta: z.string() });
/**
 * A "Related destinations" card: it shows the photo of the page it opens (client decision, 18 Dec
 * 2026). On a destination's main page it opens another destination; on its other pages, any page.
 * `image` is the photo once uploaded by hand: kept, not shown.
 */
const nearbyPlace = z.object({ name: z.string().min(1), text: z.string(), image: image.optional(), href: z.string().min(1, "Pick the page this card opens.") });
const reason = z.object({ title: z.string().min(1), text: z.string().min(1) });
const tagGroup = z.object({ title: z.string().min(1), links: z.array(link).min(1) });
/**
 * One more "Explore …" section under the page's own (client request, 15 Dec 2026): its
 * title ("Explore Delhi") and its tabs of links, the same as the first section's.
 */
const linkSection = z.object({
  title: z.string().trim().min(1, "Give the section a title.").max(120, "At most 120 characters"),
  groups: z.array(tagGroup).min(1),
});
/** The extra Explore sections, in page order. */
const moreLinks = z.array(linkSection).max(10, "At most 10 sections").default([]);
/** A travel guide card (the handbook): typed by hand, not linked to a blog post. */
const guide = z.object({ title: z.string().min(1), tag: z.string(), minutes: z.number().int().positive(), image, excerpt: z.string().optional() });
const pageHeading = z.string().trim().max(120, "At most 120 characters").optional();

/**
 * One page's itineraries and travel guides rows (16 Dec 2026): their titles (empty = the
 * standard one) and the order of their blog posts, by address. Posts not arranged yet
 * (new) come first, newest first, like tours.
 */
const postRow = z.object({
  itinerariesTitle: pageHeading,
  guidesTitle: pageHeading,
  itineraries: z.array(z.string().regex(SLUG)).max(500).default([]),
  guides: z.array(z.string().regex(SLUG)).max(500).default([]),
});
export type DestinationPostRow = z.infer<typeof postRow>;
const blankPostRow = (): DestinationPostRow => ({ itineraries: [], guides: [] });
const postRows = z
  .object(Object.fromEntries(DESTINATION_POST_PAGES.map((p) => [p, postRow.default(blankPostRow)])) as Record<(typeof DESTINATION_POST_PAGES)[number], ReturnType<typeof postRow.default>>)
  .default(() => Object.fromEntries(DESTINATION_POST_PAGES.map((p) => [p, blankPostRow()])) as Record<(typeof DESTINATION_POST_PAGES)[number], DestinationPostRow>);

/** The section titles a sub-page can change; empty = that page's standard title. */
export const SUB_PAGE_HEADING_KEYS = ["reviews", "info", "guides", "faqs", "nearby", "why", "links"] as const;

/**
 * A destination sub-page's own version of the shared parts (decided 14 Dec 2026). Every
 * part is optional: empty (or absent) = the main page's, so a destination nobody has
 * filled in yet looks as before.
 */
const subPage = z.object({
  /** The big title at the top; empty = the destination's name. */
  title: pageHeading,
  /** The line under the title; empty = the main page's tagline. */
  tagline: z.string().trim().max(300).optional(),
  /**
   * Tours, Things to do, Attractions and Cabs pages (15–18 Dec 2026): its one background
   * photo at the top, no film or slideshow. Empty = the Tours page shows the main page's
   * first photo; the other pages show the main page's photos and film.
   */
  photo: image.optional(),
  /**
   * Tours page only: the "Popular … tours" row's title; empty = named after the label the
   * row shows (its own, `sectionLabels.toursPopular`): "Popular Meghalaya tours", "New
   * tours in Meghalaya"… (15 Dec 2026).
   */
  popularTitle: pageHeading,
  /**
   * Tours page only: the "Top … experiences" row's title; empty = named after the label the
   * row shows (its own, `sectionLabels.toursThings`) (15 Dec 2026).
   */
  thingsTitle: pageHeading,
  /**
   * Tours page only: the "Top attractions in …" row's title; empty = named after the label
   * the row shows (`sectionLabels.toursAttractions`) (15 Dec 2026).
   */
  attractionsTitle: pageHeading,
  /**
   * Things to do page only (15 Dec 2026, mirroring the Tours page): the title of the row under
   * the photo ("Top … experiences", its label `sectionLabels.topThings`) and of its "Popular …
   * tours" row (its own label `sectionLabels.thingsTours`); empty = named after the label.
   */
  topTitle: pageHeading,
  toursTitle: pageHeading,
  /** Things to do page only: the dark box after the first few cards; absent or all empty = none. */
  interlude: z.object({ title: z.string(), text: z.string(), cta: z.string() }).optional(),
  intro: z.array(z.string().trim().min(1)).default([]),
  reviews: z.array(hubReview).default([]),
  info: travelInfo.optional(),
  /**
   * Tours, Things to do and Attractions pages (client request, 16 Dec 2026): the admin's own
   * HTML design for the "Important information" section, shown instead of the travel
   * information tabs. Shown in a sandboxed frame: no script in it runs, and its styles
   * don't touch the rest of the page. Empty = the tabs.
   */
  infoHtml: z.string().max(100_000, "At most 100,000 characters.").optional(),
  guides: z.array(guide).default([]),
  faqs: z.array(faq).default([]),
  callback: callbackBox.optional(),
  /** On the Tours page a destination's address opens that destination's Tours page. */
  nearby: z.array(nearbyPlace).default([]),
  /** Sections staff added on this page (30 Dec 2026); their places: features/destinations/destination-slots.ts. Never the main page's. */
  added: addedSectionsSchema,
  why: z.array(reason).default([]),
  tagGroups: z.array(tagGroup).default([]),
  /** Extra Explore sections; empty = the main page's. */
  moreLinks,
  headings: z.object(Object.fromEntries(SUB_PAGE_HEADING_KEYS.map((k) => [k, pageHeading])) as Record<(typeof SUB_PAGE_HEADING_KEYS)[number], typeof pageHeading>).default({}),
  /**
   * What Google shows for this page; empty = the page's standard title and the main page's
   * description. `image`: its share photo (15 Dec 2026); empty = the main page's.
   */
  seo: z.object({ title: z.string().trim().max(120).optional(), description: z.string().trim().max(300).optional(), image: image.optional() }).default({}),
});
export type DestinationSubPage = z.infer<typeof subPage>;

/**
 * One theme page's own content (/destinations/<slug>/tours/<theme>/, client request 19 Dec
 * 2026), kept in its destination under the theme's id. Every part is optional: empty = what
 * the page showed before (automatic, or the Tours page's). The tour cards, filter, reviews
 * and numbers stay automatic.
 */
const themePage = z.object({
  /**
   * Whether the theme has its own page (Admin → Destinations → Theme pages, "Give this theme
   * its own page", client request 21 Dec 2026). Off or absent: no page; picking the theme on
   * the Tours (or Things to do) page shows more there with "Show more", and the page's address
   * sends visitors to that page. The pages that existed then were switched on.
   */
  ownPage: z.boolean().optional(),
  /** The background photo at the top; empty = the Tours page's. */
  photo: image.optional(),
  /** The big title; empty = "Meghalaya family tour packages". */
  title: pageHeading,
  /** The line under the title; empty = the Tours page's. */
  tagline: z.string().trim().max(300).optional(),
  /** The paragraphs under the numbers (with "Read more"); empty = the Tours page's. */
  intro: z.array(z.string().trim().min(1)).default([]),
  /** The heading above the tour cards; empty = the title. */
  listTitle: pageHeading,
  /** Sections staff added on this page (30 Dec 2026); their places: features/destinations/destination-slots.ts.  */
  added: addedSectionsSchema,
  /** Empty = the Tours page's FAQs. */
  faqs: z.array(faq).default([]),
  /** Empty = automatic title and description, and the Tours page's share photo. */
  seo: z.object({ title: z.string().trim().max(120).optional(), description: z.string().trim().max(300).optional(), image: image.optional() }).default({}),
});
export type DestinationThemePage = z.infer<typeof themePage>;
export const blankThemePage = (): DestinationThemePage => ({ intro: [], added: [], faqs: [], seo: {} });

/** Whether a destination's tour theme has its own page (switched on in Theme pages). */
export const hasThemePage = (d: { themePages?: Record<string, { ownPage?: boolean }> }, theme: string) => d.themePages?.[theme]?.ownPage === true;
/** Whether a destination's experience theme has its own page (switched on in Theme pages). */
export const hasExperienceThemePage = (d: { experienceThemePages?: Record<string, { ownPage?: boolean }> }, theme: string) => d.experienceThemePages?.[theme]?.ownPage === true;
/** Whether an attraction theme has its own page in this destination (21 Dec 2026). */
export const hasAttractionThemePage = (d: { attractionThemePages?: Record<string, { ownPage?: boolean }> }, theme: string) => d.attractionThemePages?.[theme]?.ownPage === true;
export const blankSubPage = (): DestinationSubPage => ({ intro: [], added: [], reviews: [], guides: [], faqs: [], nearby: [], why: [], tagGroups: [], moreLinks: [], headings: {}, seo: {} });

/**
 * The Attractions page's row titles that can be typed (Phase 5, 14 Dec 2026); empty = the
 * standard title (`attractionRowTitles`). The last two show on each attraction's own page.
 */
export const ATTRACTION_ROW_KEYS = ["topThings", "popular", "places", "itineraries", "moreTours", "morePlaces", "placeFaqs"] as const;
/**
 * The Attractions page's three card rows, each picked by search in its Attractions page tab
 * (client decisions, 21 Dec 2026): any mix of tours, experiences ("tour:<address>", both live
 * at /tours/<address>/) and attractions ("attraction:<address>"), in this order. Empty or
 * absent: the row is hidden. Labels and the tours' "Attractions page" tick no longer decide them.
 */
export const ATTRACTION_PICK_ROWS = ["topThings", "popular", "moreTours"] as const;
export type AttractionPickRow = (typeof ATTRACTION_PICK_ROWS)[number];
export const ATTRACTION_PICK = /^(?:tour|attraction):[a-z0-9-]+$/;
const pickList = z.array(z.string().regex(ATTRACTION_PICK)).max(40, "At most 40 cards in a row.");
const attractionsSubPage = subPage.extend({
  rows: z.object(Object.fromEntries(ATTRACTION_ROW_KEYS.map((k) => [k, pageHeading])) as Record<(typeof ATTRACTION_ROW_KEYS)[number], typeof pageHeading>).default({}),
  picks: z.object({ topThings: pickList.default([]), popular: pickList.default([]), moreTours: pickList.default([]) }).partial().default({}),
});
export type AttractionsSubPage = z.infer<typeof attractionsSubPage>;
export const blankAttractionsPage = (): AttractionsSubPage => ({ ...blankSubPage(), rows: {}, picks: {} });

/**
 * The Cabs page's section titles that can be typed (client request, 16 Dec 2026); empty = the
 * standard title (`cabRowTitles`). What these sections list stays automatic (Cab pages, Cab
 * fares, Taxi packages).
 */
export const CAB_ROW_KEYS = ["book", "cabs", "outstation", "packages", "transfers", "hourly"] as const;
const cabsSubPage = subPage.extend({
  rows: z.object(Object.fromEntries(CAB_ROW_KEYS.map((k) => [k, pageHeading])) as Record<(typeof CAB_ROW_KEYS)[number], typeof pageHeading>).default({}),
});
export type CabsSubPage = z.infer<typeof cabsSubPage>;
export const blankCabsPage = (): CabsSubPage => ({ ...blankSubPage(), rows: {} });

/**
 * Records saved before the Cabs page's cab order (16 Dec 2026) used the order of their stored
 * cab list (`cabs`); they get it as their starting order, so their page looks the same.
 */
const withCabOrder = (value: unknown) => {
  if (!value || typeof value !== "object" || "cabOrder" in value) return value;
  const cabs = (value as { cabs?: unknown }).cabs;
  const order = Array.isArray(cabs) ? cabs.map((c: { slug?: unknown }) => c?.slug).filter((s): s is string => typeof s === "string") : [];
  return { ...value, cabOrder: order };
};

/**
 * Records saved before the must-visit section had its own photos used slideshow
 * photos 2 to 5 there; they get those as their starting list. Once saved, the
 * record keeps its own list (an empty one included).
 */
const withStatementImages = (value: unknown) => {
  if (!value || typeof value !== "object" || "statementImages" in value) return value;
  const images = (value as { hero?: { images?: unknown } }).hero?.images;
  const start = Array.isArray(images) ? images.slice(1, 5).map((p: { src?: unknown; alt?: unknown }) => ({ src: p?.src, alt: p?.alt })) : [];
  return { ...value, statementImages: start };
};

/**
 * Records saved before labels: every attraction was in "Top attractions", so each gets
 * Popular (the section's starting label). Once saved, each keeps its own ticks.
 */
const withAttractionLabels = (value: unknown) => {
  if (!value || typeof value !== "object" || "sectionLabels" in value) return value;
  const attractions = (value as { attractions?: unknown }).attractions;
  if (!Array.isArray(attractions)) return value;
  return { ...value, attractions: attractions.map((a) => (a && typeof a === "object" && !("labels" in a) ? { ...a, labels: [POPULAR] } : a)) };
};

/**
 * Records saved before the Tours page's "Top … experiences" row had its own label shared the
 * Things to do page's (`topThings`): they start with that one, so the row stays the same.
 */
const withToursThings = (value: unknown) => {
  if (!value || typeof value !== "object") return value;
  const labels = (value as { sectionLabels?: unknown }).sectionLabels;
  if (!labels || typeof labels !== "object") return value;
  const l = labels as { topThings?: unknown; tours?: unknown };
  const start = {
    ...(!("toursThings" in labels) && typeof l.topThings === "string" && { toursThings: l.topThings }),
    // The Things to do page's Popular tours row used the main page's Top tours label.
    ...(!("thingsTours" in labels) && typeof l.tours === "string" && { thingsTours: l.tours }),
    // The Attractions page's two rows under the photo borrowed the same two (18 Dec 2026).
    ...(!("attractionsThings" in labels) && typeof l.topThings === "string" && { attractionsThings: l.topThings }),
    ...(!("attractionsPopular" in labels) && typeof l.tours === "string" && { attractionsPopular: l.tours }),
  };
  return Object.keys(start).length ? { ...value, sectionLabels: { ...labels, ...start } } : value;
};

/** "tour:<slug>" or "experience:<slug>": one item in a Things to do page's order. */
export const THING_KEY = /^(tour|experience):[a-z0-9-]+$/;

export const destinationSchema = z.preprocess(
  (value) => withCabOrder(withToursThings(withAttractionLabels(withStatementImages(value)))),
  z
  .object({
    slug: z.string().regex(/^[a-z0-9-]+$/),
    name: z.string().min(1),
    /**
     * `image`: the photo shown when the page is shared or found (Google, WhatsApp, Facebook),
     * 15 Dec 2026; empty = the first big photo. The Cabs page uses it too.
     */
    seo: z.object({ title: z.string().min(1), description: z.string().min(1), image: image.optional() }),
    hero: z.object({
      tagline: z.string().min(1),
      /** Intro copy; the first paragraph shows in full, the rest sit behind "Read more". */
      intro: z.array(z.string()).min(1),
      /** The hero slideshow. `place` is the caption ("Umngot River · Dawki"). */
      images: z.array(image.extend({ place: z.string().optional() })).min(3),
      /** Optional background film (muted, looping). The photos remain the fallback. */
      video: z.object({ src: z.string().min(1), poster: z.string().min(1) }).optional(),
    }),
    /**
     * Tours and experiences aren't listed here: each one ticks its destinations, and the
     * filter chips are the themes (Admin → Themes) they use (14 Dec 2026). Cabs keep their
     * own theme list.
     *
     * `attractionThemes` is no longer edited or read by this code: attractions tick the
     * shared attraction list on Admin → Themes (15 Dec 2026). Every save stores a copy of
     * that list here, because the live site's older code checks each attraction's ticks
     * against it. Remove after this work is deployed (TODO.md).
     */
    attractionThemes: z.array(category).default([]),
    cabThemes: z.array(category).default([]),
    /**
     * The order of the Tours page: tour addresses, arranged in the admin. The page lists
     * every published tour that ticks this destination; those not in this list yet (new
     * ones) come first, newest first (user's decision, 14 Dec 2026).
     */
    tourOrder: z.array(z.string().regex(SLUG)).max(2000).default([]),
    /** The same for the Things to do page: "experience:<slug>" and "tour:<slug>" (tours of a day or less). */
    thingOrder: z.array(z.string().regex(THING_KEY)).max(2000).default([]),
    /**
     * The order of its attractions (their own records since 16 Dec 2026), by address: those
     * not in this list yet (new, or just published) come first, newest first, like tours.
     */
    attractionOrder: z.array(z.string().regex(SLUG)).max(2000).default([]),
    /** Each page's itineraries and travel guides rows, from the blog: titles and order. */
    postRows,
    /** Shown inside the tour grid, after the first row ("content in between"). */
    interlude: z.object({ title: z.string(), text: z.string(), cta: z.string() }),
    attractions: z.array(attraction).default([]),
    cabs: z.array(hubCab).default([]),
    /**
     * The Cabs page's cab cards' order (16 Dec 2026), arranged on its Cabs page tab: cab page
     * addresses. Cabs not in it yet show first, A–Z. The cards themselves fill in by places.
     * `cabs` above keeps the older list for the live site's older code (TODO.md).
     */
    cabOrder: z.array(z.string().regex(/^[a-z0-9-]+$/)).default([]),
    /**
     * The destination's places ("Shillong", "Shillong Airport (Umroi)", "Nongriat"…): a
     * setting, never shown on the website. Its cab cards and its Cabs page's routes,
     * transfers, packages and hourly rentals are the ones that start or end at one of
     * them. Empty: no cab cards, and the Cabs page's lists show everything.
     */
    places: z.array(z.string().trim().min(1)).default([]),
    reviews: z.array(hubReview).default([]),
    info: travelInfo.optional(),
    /** Travel guide / blog posts. */
    guides: z.array(guide).default([]),
    /** Sections staff added on the main page (30 Dec 2026); the other pages have their own. */
    added: addedSectionsSchema,
    /** The big "must-visit" line; words in [brackets] are set in an outlined pill. */
    statement: z.string().optional(),
    /** The photos floating around the must-visit line (up to 4; on phones, a strip under it). */
    statementImages: z.array(image).max(4, "At most 4 photos").default([]),
    /**
     * The Attractions page's own versions of the same parts as the Tours and Things to do
     * pages (Phase 1 of the attractions work, 14 Dec 2026). It used to hold only an intro,
     * FAQs, a callback box and a cover photo; those load into this shape as they are, and
     * `photo` controls the background photo at the top of the Attractions page.
     */
    attractionsPage: attractionsSubPage.default(blankAttractionsPage),
    /** The Cabs page's own title, intro, section titles, reviews title, FAQs, nearby, reasons, links and SEO (16 Dec 2026). */
    cabsPage: cabsSubPage.default(blankCabsPage),
    /** The Tours page's own title, intro, reviews, info, FAQs, nearby, reasons, links and SEO. */
    toursPage: subPage.default(blankSubPage),
    /** Each theme page's own content, by theme id ("family"); none = all automatic (19 Dec 2026). */
    themePages: z.record(z.string().regex(SLUG), themePage).default({}),
    /**
     * Each experience theme page's own content (/destinations/<slug>/experiences/<theme>/), by
     * experience theme id; apart from `themePages` because the two theme lists can share an id
     * (client request 19 Dec 2026). Empty boxes fall back to the Things to do page's.
     */
    experienceThemePages: z.record(z.string().regex(SLUG), themePage).default({}),
    /**
     * Each attraction theme page's own content (/destinations/<slug>/waterfalls-places/, 21 Dec
     * 2026), by attraction theme id; its own list like the other two. Every one starts without
     * its own page (decided 21 Dec 2026). Empty boxes fall back to the Attractions page's.
     */
    attractionThemePages: z.record(z.string().regex(SLUG), themePage).default({}),
    /**
     * The Things to do page's own versions of the same parts (14 Dec 2026). Its intro, FAQs
     * and callback box moved here from the old `thingsToDo`, whose cover photo was never
     * shown and was removed (user's decision).
     */
    thingsPage: subPage.default(blankSubPage),
    /** Day-by-day trip plans ("3 days in Meghalaya"): what to see each day. Not priced. */
    itineraries: z
      .array(
        z.object({
          title: z.string().min(1),
          days: z.number().int().positive(),
          image,
          summary: z.string(),
          plan: z.array(z.object({ title: z.string().min(1), places: z.array(z.string()).min(1) })).min(1),
          /**
           * Slug of the blog post with the full itinerary; the card's "Read full itinerary"
           * opens /blog/<slug>/. None, or a post that isn't published: no button.
           */
          blog: z.string().optional(),
        }),
      )
      .default([]),
    /** At-a-glance facts beside the destination title ("Best time", "Nearest airport", …). */
    quickFacts: z.array(z.object({ label: z.string().min(1), value: z.string().min(1) })).default([]),
    /** "Good to know": tips and facts, each led by a big figure or phrase. */
    facts: z.array(z.object({ value: z.string().min(1), label: z.string().min(1), text: z.string().min(1) })).default([]),
    faqs: z.array(z.object({ question: z.string().min(1), answer: z.string().min(1) })).default([]),
    /** "Couldn't find what you're looking for?" card next to the FAQ. */
    callback: z.object({ title: z.string(), text: z.string(), cta: z.string() }).optional(),
    nearby: z.array(nearbyPlace).default([]),
    why: z.array(z.object({ title: z.string().min(1), text: z.string().min(1) })).default([]),
    /** SEO link blocks at the bottom; titles and links are written per hub. */
    tagGroups: z.array(z.object({ title: z.string().min(1), links: z.array(link).min(1) })).default([]),
    /** More "Explore …" sections under the first, each with its own title and link tabs (15 Dec 2026). */
    moreLinks,
    /**
     * Which label (Admin → Labels) each section shows: tours, attractions, and things to do
     * carrying it on the main page, and `recommended` for the Tours page's "Recommended …
     * tours" row, and `topThings` / `recommendedThings` for the Things to do page's "Top …
     * experiences" and "Recommended things to do in …" rows (decided 14 Dec 2026; a row with
     * nothing carrying its label is hidden). A deleted
     * label falls back to Popular. Things to do start with Recommended: many of them are
     * short tours that are also in the tour list, and Popular there would put them in
     * "Top tours" too.
     */
    sectionLabels: z
      .object({
        tours: z.string().default(POPULAR),
        attractions: z.string().default(POPULAR),
        things: z.string().default(RECOMMENDED),
        recommended: z.string().default(RECOMMENDED),
        topThings: z.string().default(TOP_RATED),
        recommendedThings: z.string().default(RECOMMENDED),
        /** "Top attractions" on the Tours page and on the Things to do page, each its own choice (Phase 3, 14 Dec 2026). */
        toursAttractions: z.string().default(POPULAR),
        thingsAttractions: z.string().default(POPULAR),
        /** "More … tours" on the Attractions page: the Tours page's tours with this label. */
        attractionsTours: z.string().default(RECOMMENDED),
        /**
         * The Tours page's row under the photo ("Popular … tours"): its own label, apart from
         * the main page's Top tours (client request, 15 Dec 2026).
         */
        toursPopular: z.string().default(POPULAR),
        /**
         * The Tours page's "Top … experiences" row: its own label, apart from the Things to do
         * page's (15 Dec 2026). Records saved before start with that page's choice
         * (`withToursThings`), so the row doesn't change.
         */
        toursThings: z.string().default(TOP_RATED),
        /**
         * The Things to do page's "Popular … tours" row: its own label, apart from the main
         * page's Top tours (15 Dec 2026). Records saved before start with that one
         * (`withToursThings`), so the row doesn't change.
         */
        thingsTours: z.string().default(POPULAR),
        /**
         * The Attractions page's "Top … experiences" and "Popular … tours" rows: their own
         * labels (client request, 18 Dec 2026), apart from the Things to do page's and the main
         * page's Top tours that they used. Records saved before start with those
         * (`withToursThings`), so the rows don't change.
         */
        attractionsThings: z.string().default(TOP_RATED),
        attractionsPopular: z.string().default(POPULAR),
      })
      .default({
        tours: POPULAR,
        attractions: POPULAR,
        things: RECOMMENDED,
        recommended: RECOMMENDED,
        topThings: TOP_RATED,
        recommendedThings: RECOMMENDED,
        toursAttractions: POPULAR,
        thingsAttractions: POPULAR,
        attractionsTours: RECOMMENDED,
        toursPopular: POPULAR,
        toursThings: TOP_RATED,
        thingsTours: POPULAR,
        attractionsThings: TOP_RATED,
        attractionsPopular: POPULAR,
      }),
    /** The main page's section titles, each optional: empty = the standard title (headings.ts). */
    headings: z.object(Object.fromEntries(HEADING_KEYS.map((k) => [k, z.string().trim().max(120, "At most 120 characters").optional()])) as Record<HeadingKey, z.ZodOptional<z.ZodString>>).default({}),
  })
  .superRefine((d, ctx) => {
    const check = (list: { id: string }[], used: string[], who: string) => {
      const ids = new Set(list.map((c) => c.id));
      for (const c of used) if (!ids.has(c)) ctx.addIssue({ code: "custom", message: `${who} uses unknown theme "${c}"` });
    };
    // Attractions tick the shared attraction list (Admin → Themes, 15 Dec 2026): unknown
    // ticks are dropped on save (destinations.service.ts), not refused here.
    for (const c of d.cabs) check(d.cabThemes, c.themes, `Cab "${c.slug}"`);
    // Each attraction has its own page at …/attractions/<slug>/, so two can't share one.
    const seen = new Set<string>();
    d.attractions.forEach((a, i) => {
      if (seen.has(a.slug)) ctx.addIssue({ code: "custom", path: ["attractions", i, "slug"], message: `Another attraction already uses the address "${a.slug}"` });
      seen.add(a.slug);
    });
  }),
);
/** A destination as stored and edited in the admin. */
export type DestinationData = z.infer<typeof destinationSchema>;
/**
 * A destination as the website shows it: the picks replaced by ready cards. `listings`:
 * the Tours page; `outings`: the Things to do page. Only published tours and experiences.
 */
export type Destination = Omit<DestinationData, "attractions"> & {
  listings: DestinationListing[];
  outings: DestinationListing[];
  /** "Top tours" / "Popular … tours": every tour and experience here carrying the label chosen for that row. */
  popular: DestinationListing[];
  /**
   * The tours and experiences that tick only the Attractions page (16 Dec 2026), newest
   * first: on no list page, only in the Attractions page's rows (and Popular ones in "Top tours").
   */
  attractionsOnly: DestinationListing[];
  /** The Tours page's row under the photo: every tour and experience here with that row's own label. */
  toursPopular: DestinationListing[];
  /**
   * The Tours page's filter chips: the themes its tours use, in Admin → Themes order. Each
   * also has a theme page; `wording` is how the theme reads in its titles, if set.
   */
  categories: { id: string; label: string; wording?: string }[];
  /** The Things to do page's filter chips, the same way. */
  experienceThemes: { id: string; label: string }[];
  /** With `badge`: the first of its labels with a badge (Admin → Labels). */
  attractions: (DestinationData["attractions"][number] & { badge?: string })[];
  /**
   * Its own pages that have something in them (client request, 26 Dec 2026): Tours with a tour,
   * Experiences with a thing to do, Attractions with a place, Cabs with a cab page or a row of the
   * cab price list. The others have no tab, no links and no sitemap line, and their address goes
   * to the main page until something is added.
   */
  openSections: DestinationSection[];
};
export type DestinationAttraction = Destination["attractions"][number];

/** A cab as the hub shows it: title and photo from the cab page, fare from the price list (or the page's card price). */
export type HubCabCard = { slug: string; title: string; href: string; image: { src: string; alt: string }; fare?: number; themes: string[] };
