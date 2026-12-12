import { z } from "zod";

const image = z.object({ src: z.string().min(1), alt: z.string() });

/** A theme chip ("Waterfalls", "Honeymoon", …). Tours, experiences, attractions and cabs each have their own list. */
const category = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  label: z.string().min(1),
});

const SLUG = /^[a-z0-9-]+$/;

/**
 * A tour picked from the Tours section for this destination's Tours page. Everything
 * the card shows (title, photos, duration, price, route, rating) is read from the tour
 * itself; only what belongs to this destination is kept here. List order = card order.
 */
const tourPick = z.object({
  slug: z.string().regex(SLUG),
  /** Also in "Top tours" on the main page. */
  popular: z.boolean().default(false),
  /** Tour themes (ids from `categories`): the filter chips on the Tours page. */
  categories: z.array(z.string()).default([]),
});
export type DestinationTourPick = z.infer<typeof tourPick>;

/** Something picked for the Things to do page: an experience, or a short tour from the Tours section. */
const thingPick = z.object({
  kind: z.enum(["experience", "tour"]),
  slug: z.string().regex(SLUG),
  /** Things to do themes (ids from `experienceThemes`). */
  themes: z.array(z.string()).default([]),
});
export type DestinationThingPick = z.infer<typeof thingPick>;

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
  /** Tour themes (ids from `categories`). */
  categories: string[];
  /** Things to do themes (ids from `experienceThemes`). */
  experienceThemes: string[];
  popular: boolean;
};

const attraction = z.object({
  name: z.string().min(1),
  place: z.string(),
  text: z.string().min(1),
  image,
  /** More photos for the card's gallery (the cover `image` comes first). */
  images: z.array(image).default([]),
  /** Route stops that reach it; "show tours that visit it" matches these against each tour's route. */
  stops: z.array(z.string()).min(1),
  /** Tour themes it belongs to (ids from the hub's `categories`; the tour page filter uses these). */
  categories: z.array(z.string()).default([]),
  /** Its own page: /destinations/<destination>/attractions/<slug>/. */
  slug: z.string().regex(/^[a-z0-9-]+$/),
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
  /** Attraction themes (ids from `attractionThemes`; the destination page uses these). */
  themes: z.array(z.string()).default([]),
});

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

const travelInfo = z.object({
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

const link = z.object({ label: z.string().min(1), href: z.string().min(1) });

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

export const destinationSchema = z.preprocess(
  withStatementImages,
  z
  .object({
    slug: z.string().regex(/^[a-z0-9-]+$/),
    name: z.string().min(1),
    seo: z.object({ title: z.string().min(1), description: z.string().min(1) }),
    hero: z.object({
      tagline: z.string().min(1),
      /** Intro copy; the first paragraph shows in full, the rest sit behind "Read more". */
      intro: z.array(z.string()).min(1),
      /** The hero slideshow. `place` is the caption ("Umngot River · Dawki"). */
      images: z.array(image.extend({ place: z.string().optional() })).min(3),
      /** Optional background film (muted, looping). The photos remain the fallback. */
      video: z.object({ src: z.string().min(1), poster: z.string().min(1) }).optional(),
    }),
    /** Tour themes. */
    categories: z.array(category).min(1),
    experienceThemes: z.array(category).default([]),
    attractionThemes: z.array(category).default([]),
    cabThemes: z.array(category).default([]),
    /** The Tours page: tours picked from the Tours section, in card order. */
    tours: z.array(tourPick).default([]),
    /** The Things to do page: experiences and short tours, in card order. */
    things: z.array(thingPick).default([]),
    /** Shown inside the tour grid, after the first row ("content in between"). */
    interlude: z.object({ title: z.string(), text: z.string(), cta: z.string() }),
    attractions: z.array(attraction).default([]),
    cabs: z.array(hubCab).default([]),
    /**
     * The destination's places ("Shillong", "Shillong Airport (Umroi)", "Nongriat"…).
     * Its Cabs page lists only the cab routes, transfers, packages and hourly rentals
     * that start or end at one of them (empty = all), and the admin suggests the tours
     * and experiences whose name mentions one of them (or the destination's name).
     */
    places: z.array(z.string().trim().min(1)).default([]),
    reviews: z.array(hubReview).default([]),
    info: travelInfo.optional(),
    /** Travel guide / blog posts. */
    guides: z.array(z.object({ title: z.string().min(1), tag: z.string(), minutes: z.number().int().positive(), image, excerpt: z.string().optional() })).default([]),
    /** The big "must-visit" line; words in [brackets] are set in an outlined pill. */
    statement: z.string().optional(),
    /** The photos floating around the must-visit line (up to 4; on phones, a strip under it). */
    statementImages: z.array(image).max(4, "At most 4 photos").default([]),
    /** The destination's Things to Do page: its own intro, cover, FAQs and callback text. */
    thingsToDo: z
      .object({
        cover: image.optional(),
        intro: z.array(z.string()).min(1),
        faqs: z.array(z.object({ question: z.string().min(1), answer: z.string().min(1) })).default([]),
        callback: z.object({ title: z.string(), text: z.string(), cta: z.string() }).optional(),
      })
      .optional(),
    /** The destination's Attractions page: its own intro, cover, FAQs and callback text. */
    attractionsPage: z
      .object({
        cover: image.optional(),
        intro: z.array(z.string()).min(1),
        faqs: z.array(z.object({ question: z.string().min(1), answer: z.string().min(1) })).default([]),
        callback: z.object({ title: z.string(), text: z.string(), cta: z.string() }).optional(),
      })
      .optional(),
    /** Day-by-day trip plans ("3 days in Meghalaya"): what to see each day. Not priced. */
    itineraries: z
      .array(
        z.object({
          title: z.string().min(1),
          days: z.number().int().positive(),
          image,
          summary: z.string(),
          plan: z.array(z.object({ title: z.string().min(1), places: z.array(z.string()).min(1) })).min(1),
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
    nearby: z.array(z.object({ name: z.string().min(1), text: z.string(), image, href: z.string().min(1) })).default([]),
    why: z.array(z.object({ title: z.string().min(1), text: z.string().min(1) })).default([]),
    /** SEO link blocks at the bottom; titles and links are written per hub. */
    tagGroups: z.array(z.object({ title: z.string().min(1), links: z.array(link).min(1) })).default([]),
  })
  .superRefine((d, ctx) => {
    const check = (list: { id: string }[], used: string[], who: string) => {
      const ids = new Set(list.map((c) => c.id));
      for (const c of used) if (!ids.has(c)) ctx.addIssue({ code: "custom", message: `${who} uses unknown theme "${c}"` });
    };
    d.tours.forEach((t, i) => check(d.categories, t.categories, `Tour ${i + 1} ("${t.slug}")`));
    d.things.forEach((t, i) => check(d.experienceThemes, t.themes, `Thing to do ${i + 1} ("${t.slug}")`));
    for (const a of d.attractions) {
      check(d.categories, a.categories, `Attraction "${a.name}"`);
      check(d.attractionThemes, a.themes, `Attraction "${a.name}"`);
    }
    for (const c of d.cabs) check(d.cabThemes, c.themes, `Cab "${c.slug}"`);
    const tourSeen = new Set<string>();
    d.tours.forEach((t, i) => {
      if (tourSeen.has(t.slug)) ctx.addIssue({ code: "custom", path: ["tours", i, "slug"], message: "This tour is already in the list." });
      tourSeen.add(t.slug);
    });
    const thingSeen = new Set<string>();
    d.things.forEach((t, i) => {
      const key = `${t.kind}:${t.slug}`;
      if (thingSeen.has(key)) ctx.addIssue({ code: "custom", path: ["things", i, "slug"], message: "This is already in the list." });
      thingSeen.add(key);
    });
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
export type Destination = Omit<DestinationData, "tours" | "things"> & { listings: DestinationListing[]; outings: DestinationListing[] };
export type DestinationAttraction = Destination["attractions"][number];

/** A cab as the hub shows it: title and photo from the cab page, fare from the price list (or the page's card price). */
export type HubCabCard = { slug: string; title: string; href: string; image: { src: string; alt: string }; fare?: number; themes: string[] };
