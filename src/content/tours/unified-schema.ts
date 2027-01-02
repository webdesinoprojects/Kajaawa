/**
 * One tour (client decisions, 18 Dec 2026): Admin → Tours and Admin → Experiences become one
 * "Tours" section. Every item is a tour in this shape, whatever it was before:
 * - `type` says whether the admin calls it a tour or an experience (the admin list's filter
 *   and a new item's starting settings; where it shows on the website is still `pages`);
 * - packages are the experience kind (each with its own day plan, hotels and per person or
 *   per group prices), so a former tour's single day plan is copied into each package;
 * - `payment` is per tour: paid in full, or an advance of `percent`;
 * - Overview and Good to know are plain lines; a former tour's formatted text (bold, links,
 *   tables) is kept in `formatted`, not shown;
 * - "You might also like" is the picked tours (`related`, any type) under `relatedTitle`.
 *
 * Saved data of the older kinds (a tour with `price.tiers`, an experience with `packages` and no
 * `type`) is turned into this shape when read (`toUnifiedTour`), so it can be switched over a
 * record at a time. Pure, safe for the browser.
 */
import { z } from "zod";
import { listingPagesSchema, withListingPages } from "@/content/destinations/listing-pages";
import {
  experienceDays,
  experienceImageSchema,
  experiencePackageSchema,
  kidsAgeSchema,
  experienceSchema,
  FACT_ICONS,
  linkBlockLinkSchema,
  type Experience,
} from "@/content/experiences/schema";
import { addedSectionsSchema } from "@/content/sections/schema";
import { daysFromDuration } from "@/features/destinations/destination-picks";
import { tourSchema, withVisitedAttractions, type ContentBlock, type InlineRun, type Tour } from "./schema";

export const TOUR_TYPES = ["tour", "experience"] as const;
export type TourType = (typeof TOUR_TYPES)[number];

/**
 * The destination pages a tour is listed on, from its Type (client decision, 21 Dec 2026): Tour →
 * the Tours page, Experience → the Things to do page, Both → both. Type is the one setting; the
 * stored `pages` (and the older `showOn`) follow it on every save, for the website and the live
 * site's older code.
 */
export function pagesForType(tour: { type: TourType; bothTypes?: boolean }): ("tours" | "things")[] {
  if (tour.bothTypes) return ["tours", "things"];
  return tour.type === "experience" ? ["things"] : ["tours"];
}

/** The advance a former tour took online before payment was set per tour (TOUR_PART_PERCENT). */
export const DEFAULT_ADVANCE_PERCENT = 30;

const slugList = z.array(z.string().regex(/^[a-z0-9-]+$/));

/** Paid in full online, or an advance of `percent` online with the rest collected before the trip. */
const payment = z
  .object({
    mode: z.enum(["full", "advance"]),
    percent: z.number({ error: "Enter the advance as a number." }).int("Whole numbers only.").min(1, "From 1 to 99.").max(99, "From 1 to 99.").optional(),
  })
  .superRefine((p, ctx) => {
    if (p.mode === "advance" && p.percent === undefined) ctx.addIssue({ code: "custom", path: ["percent"], message: "Enter the advance percentage." });
  });
export type TourPayment = z.infer<typeof payment>;

const unifiedObject = z
  .object({
    slug: z.string().regex(/^[a-z0-9-]+$/),
    type: z.enum(TOUR_TYPES),
    /**
     * Type "Both" in the admin (client, 20 Dec 2026): listed under both the Tours and the
     * Experiences filter. `type` stays what it was, so its page wording, reviews and listings don't
     * change (and the live site's older code, which knows only tour / experience, still reads it).
     */
    bothTypes: z.literal(true).optional(),
    title: z.string().trim().min(1).max(200),
    seo: z.object({ title: z.string().min(1), description: z.string(), image: experienceImageSchema.optional() }),
    /** The place in the hero ("Shillong, Meghalaya"); empty leaves it out. */
    location: z.object({ name: z.string(), region: z.string(), href: z.string().optional() }).default({ name: "", region: "" }),
    categories: z.array(z.string()).default([]),
    labels: z.array(z.string().regex(/^[a-z0-9-]+$/)).max(50).default([]),
    destinations: slugList.max(50).default([]),
    mainDestination: z.string().regex(/^[a-z0-9-]+$/).optional(),
    /** Themes on the Tours page (the tour list, Admin → Themes). */
    themes: slugList.max(30).default([]),
    /** Themes on the Things to do page (the experience list, Admin → Themes). */
    thingsThemes: slugList.max(30).default([]),
    pages: listingPagesSchema,
    /** For the live site's older code only (listing-pages.ts). */
    showOn: z.enum(["tours", "things", "both"]).default("tours"),
    /**
     * The "Our Taxi Service" strip above the footer (client request, 21 Dec 2026). Unset = as
     * before: shown on a tour, not on an experience.
     */
    taxiLinks: z.boolean().optional(),
    /** "multi" (2 days or more), "day" (one day), "hourly" (a few hours); `label` as shown ("5 Days / 4 Nights"). */
    duration: z.object({ type: z.enum(["multi", "day", "hourly"]), label: z.string() }),
    /**
     * The old typed rating. Since 18 Dec 2026 the website shows the average of its reviews
     * instead (getTour fills this in); the typed values stay stored for the live site's older
     * code and are no longer edited.
     */
    rating: z.object({
      average: z.number().min(0).max(5),
      count: z.number().int().nonnegative(),
      breakdown: z.array(z.object({ label: z.string(), score: z.number().min(0).max(5) })).default([]),
    }),
    gallery: z.array(experienceImageSchema).default([]),
    facts: z.array(z.object({ icon: z.enum(FACT_ICONS), title: z.string(), text: z.string() })).default([]),
    summary: z.string(),
    highlights: z.array(z.string()).default([]),
    /** Overview: plain paragraphs. */
    description: z.array(z.string()).default([]),
    includes: z.array(z.string()).default([]),
    excludes: z.array(z.string()).default([]),
    notSuitableFor: z.array(z.string()).default([]),
    /** Good to know: headed groups of plain lines. */
    importantInfo: z.array(z.object({ title: z.string(), items: z.array(z.string()).min(1) })).default([]),
    meetingPoint: z.object({ title: z.string(), text: z.string() }).optional(),
    packages: z
      .array(experiencePackageSchema)
      .min(1)
      .refine((list) => new Set(list.map((p) => p.id)).size === list.length, { message: "Package ids must be unique" }),
    payment,
    /** The ages that count as a kid; younger ones go free (Settings → Kids' ages, 25 Dec 2026). */
    kidsAge: kidsAgeSchema.optional(),
    /**
     * "Not available now" (client request, 31 Dec 2026): the page stays published, for Google and
     * old links, but says so and can't be booked or asked for a date. `message`: the office's own words.
     */
    notAvailable: z.object({ on: z.boolean().default(false), message: z.string().trim().max(200, "At most 200 characters").optional() }).optional(),
    /** Every attraction any package's days pick, once each (`withVisitedAttractions`; never edited directly). */
    attractions: z.array(z.string()).default([]),
    faqs: z.array(z.object({ question: z.string(), answer: z.string() })).default([]),
    /** Sections staff added between the page's own (30 Dec 2026); their places: features/tours/tour-slots.ts. */
    added: addedSectionsSchema,
    /** "You might also like": picked tours (any type), in order. */
    related: slugList.max(24).default([]),
    /** Its heading; empty = "You might also like". */
    relatedTitle: z.string().trim().max(120, "At most 120 characters").optional(),
    tagGroups: z.array(z.object({ title: z.string().min(1), links: z.array(linkBlockLinkSchema).min(1) })).default([]),
    /**
     * The enquiry form on the page. Its "Most adults / Most children" went on 24 Dec 2026 (client
     * request): how many can book online is each package's own limit (`guestProblem`, pricing.ts).
     */
    enquiry: z
      .object({ formTitle: z.string().max(200) })
      .default({ formTitle: "" }),
    /** What only the big cards of the old package-list pages show. */
    card: z
      .object({
        /** Short words with icons under the title: "Breakfast", "Sightseeing"… */
        includes: z.array(z.string().min(1).max(60)).max(12).default([]),
        /** The stops: "Shillong (1N) Cherrapunji (1N)". */
        route: z.string().trim().min(1).max(200).optional(),
        /** A few sentences. */
        summary: z.string().trim().min(1).max(1500).optional(),
      })
      .default({ includes: [] }),
    /** A former tour's formatted Overview, Good to know and FAQ answers, kept as they were; not shown. */
    formatted: z.object({ overview: z.unknown(), goodToKnow: z.unknown(), faq: z.unknown() }).partial().optional(),
  })
  .superRefine((tour, ctx) => {
    const seen = new Set<string>();
    tour.related.forEach((slug, i) => {
      if (slug === tour.slug) ctx.addIssue({ code: "custom", path: ["related", i], message: "A tour can't suggest itself." });
      else if (seen.has(slug)) ctx.addIssue({ code: "custom", path: ["related", i], message: "Already in the list." });
      seen.add(slug);
    });
  });

export const unifiedTourSchema = z.preprocess(
  (raw) => withVisitedAttractions(withListingPages(toUnifiedTour(raw), "tours"), experienceDays),
  unifiedObject,
);
export type UnifiedTour = z.infer<typeof unifiedTourSchema>;

/* ------------------------------------------------------------------ From the older kinds */

/**
 * Saved data of either older kind in the one-tour shape; data already in it (it has `type`) and
 * anything that fails its own older check are returned as they are.
 */
export function toUnifiedTour(raw: unknown): unknown {
  return withoutBookingTicks(inOneShape(raw));
}

/** What a tour marked "Not available now" says, or null when it can be booked. */
export function notAvailableMessage(tour: Pick<UnifiedTour, "notAvailable" | "type">): string | null {
  return tour.notAvailable?.on ? tour.notAvailable.message || `This ${tour.type} is not available right now. Please check back later.` : null;
}

/**
 * There is no "Book online" tick on tours any more (1 Jan 2027; packages lost theirs on 24 Dec
 * 2026): the dates filled in under Inventory alone decide. Old ticks are cleared here, so they
 * can't block a package; the tour's next save stores it this way.
 */
function withoutBookingTicks(raw: unknown): unknown {
  const packages = (raw as { packages?: unknown } | null)?.packages;
  if (!Array.isArray(packages)) return raw;
  const isOff = (p: unknown) => (p as { onlineBooking?: unknown } | null)?.onlineBooking === false;
  if (!packages.some(isOff)) return raw;
  return {
    ...(raw as object),
    packages: packages.map((p) => (isOff(p) ? { ...(p as object), onlineBooking: true } : p)),
  };
}

function inOneShape(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || "type" in raw) return raw;
  if ("price" in raw || "main" in raw) {
    const tour = tourSchema.safeParse(raw);
    return tour.success ? tourToUnified(tour.data) : raw;
  }
  if ("packages" in raw) {
    const experience = experienceSchema.safeParse(raw);
    return experience.success ? experienceToUnified(experience.data) : raw;
  }
  return raw;
}

const text = (runs: InlineRun[]) => runs.map((r) => r.text).join("").replace(/\s+/g, " ").trim();

/** Formatted text as plain lines: a list becomes one line per item, a table one line per row. */
function lines(blocks: ContentBlock[]): string[] {
  return blocks
    .flatMap((b) => {
      switch (b.type) {
        case "p":
          return [text(b.content)];
        case "list":
          return b.items.map((i) => text(i));
        case "fact":
          return [`${b.label}: ${b.value}`];
        case "heading":
        case "label":
          return [b.text];
        case "table":
          return b.rows.map((r) => r.join(" · "));
      }
    })
    .filter(Boolean);
}

/** Whether plain lines would lose something: a bold word, a link or a table. */
function hasFormatting(blocks: ContentBlock[]): boolean {
  const marked = (runs: InlineRun[]) => runs.some((r) => r.bold || r.href);
  return blocks.some((b) => (b.type === "p" && marked(b.content)) || (b.type === "list" && b.items.some(marked)) || b.type === "table");
}

/** "30 min", "1-2 hr" → hourly; "1 Day" → day; "5 Days / 4 Nights" (or none) → multi. */
export function durationTypeOf(label: string | null | undefined): UnifiedTour["duration"]["type"] {
  if (!label) return "multi";
  if (!/\bdays?\b/i.test(label) && (/\b(hrs?|hours?|mins?|minutes?)\b/i.test(label) || /\d\s*(hr|min)/i.test(label))) return "hourly";
  return daysFromDuration(label) === 1 ? "day" : "multi";
}

/**
 * Its length group, as the website's length filter groups tours ("A day or less", "2–3 days",
 * "4 days or more"; tour-length.ts): a few hours and one day are a day; several days by the
 * number in the label. null when the label has no number of days.
 */
export function lengthGroupOf(duration: { type: string; label: string }): "day" | "short" | "long" | null {
  if (duration.type === "hourly" || duration.type === "day") return "day";
  const days = daysFromDuration(duration.label);
  return days === null ? null : days <= 1 ? "day" : days <= 3 ? "short" : "long";
}

/** The card's include words → the icon row's icons (unknown words get a tick). */
const INCLUDE_FACT: Record<string, (typeof FACT_ICONS)[number]> = {
  hotel: "hotel",
  transportation: "pickup",
  breakfast: "breakfast",
  camping: "camping",
  sightseeing: "sightseeing",
  activities: "activities",
};

/**
 * A former tour (decisions of 18 Dec 2026): its one day plan goes into each of its packages; each
 * price becomes a per-person package with the same id as before ("tier-<n>", its place in the
 * price list), so past bookings still find their package; with no price at all, one "Custom
 * quote" package to ask about. It keeps its 30% advance. Its text becomes plain lines, the
 * formatted text kept in `formatted`.
 */
export function tourToUnified(tour: Tour): UnifiedTour {
  const days = tour.itinerary.length
    ? tour.itinerary.map((d, i) => {
        const items = d.items.filter((item) => item.trim()).length ? d.items.filter((item) => item.trim()) : [d.title?.trim() || `Day ${i + 1}`];
        const notes = d.notes.join(" ").trim();
        return {
          title: d.title?.trim() || `Day ${i + 1}`,
          stops: items.map((item, n) => ({ title: item, kind: "visit" as const, tags: [], ...(n === items.length - 1 && notes ? { text: notes } : {}) })),
          attractions: d.attractions,
        };
      })
    : [{ title: tour.duration?.value || "Your trip", stops: [{ title: tour.title, kind: "visit" as const, tags: [] }], attractions: [] }];

  const online = tour.price.onlineBooking;
  const anyPriced = tour.price.tiers.some((t) => t.amount != null);
  const unit = (u: string) => u.replace(/^per\s+/i, "").replace(/^./, (c) => c.toUpperCase()) || "Traveller";
  const packages: UnifiedTour["packages"] = anyPriced
    ? tour.price.tiers.flatMap((t, index) =>
        t.amount == null
          ? []
          : [
              {
                id: `tier-${index}`,
                name: t.name?.trim() || "Package",
                ...(t.description?.trim() ? { summary: t.description.trim() } : {}),
                chips: [],
                pricingMode: "per-unit" as const,
          childPricing: "adult" as const,
                askGroupSize: true,
                maxTravellers: 15,
                onlineBooking: online,
                priceOptions: [{ id: "person", label: unit(t.unit), guests: { min: 1, max: 1 }, price: t.amount }],
                itinerary: days,
                hotels: t.stays.map((s) => ({ place: s.place, name: s.names, images: [], hotels: s.hotels, similar: s.similar })),
              },
            ],
      )
    : [
        {
          id: "tier-quote",
          name: tour.price.tiers[0]?.name?.trim() || "Custom quote",
          chips: [],
          pricingMode: "per-unit" as const,
          childPricing: "adult" as const,
          askGroupSize: true,
          maxTravellers: 15,
          onlineBooking: false,
          priceOptions: [{ id: "person", label: "Traveller", guests: { min: 1, max: 1 }, price: 0 }],
          itinerary: days,
          hotels: tour.price.tiers[0]?.stays.map((s) => ({ place: s.place, name: s.names, images: [], hotels: s.hotels, similar: s.similar })) ?? [],
        },
      ];

  const overview = lines(tour.overview);
  // Only what plain lines lose counts as formatting: bold words, links and tables.
  const formattedOverview = hasFormatting(tour.overview);
  const formattedNotes = tour.goodToKnow.some((s) => hasFormatting(s.blocks));
  const formattedFaq = (tour.faq?.items ?? []).some((f) => f.answer.some((r) => r.bold || r.href));
  const formatted = {
    ...(formattedOverview ? { overview: tour.overview } : {}),
    ...(formattedNotes ? { goodToKnow: tour.goodToKnow } : {}),
    ...(formattedFaq ? { faq: tour.faq } : {}),
  };
  const cover = tour.gallery.length ? tour.gallery : tour.card.image ? [{ src: tour.card.image, alt: tour.title }] : [];
  const rating = tour.card.rating ?? { average: 0, count: 0 };

  return {
    slug: tour.slug,
    type: "tour",
    title: tour.title,
    seo: { title: tour.seo.title, description: tour.seo.description, ...(tour.seo.ogImage ? { image: { src: tour.seo.ogImage, alt: tour.title } } : {}) },
    location: { name: "", region: "" },
    categories: [],
    labels: tour.labels,
    destinations: tour.destinations,
    ...(tour.mainDestination ? { mainDestination: tour.mainDestination } : {}),
    themes: tour.themes,
    thingsThemes: tour.thingsThemes,
    pages: tour.pages,
    showOn: tour.showOn,
    duration: { type: durationTypeOf(tour.duration?.value), label: tour.duration?.value ?? "" },
    rating: { average: rating.average, count: rating.count, breakdown: [] },
    gallery: cover.map(({ src, alt }) => ({ src, alt })),
    facts: [
      ...(tour.duration?.value ? [{ icon: "duration" as const, title: tour.duration.value, text: "" }] : []),
      ...tour.card.includes.map((word) => ({ icon: INCLUDE_FACT[word.trim().toLowerCase()] ?? ("included" as const), title: word, text: "" })),
    ],
    summary: tour.card.summary ?? overview[0] ?? tour.title,
    highlights: tour.highlights,
    description: overview,
    includes: tour.inclusions?.included ?? [],
    excludes: tour.inclusions?.excluded ?? [],
    notSuitableFor: [],
    importantInfo: tour.goodToKnow.map((s) => ({ title: s.title || "Good to know", items: lines(s.blocks) })).filter((s) => s.items.length),
    packages,
    payment: { mode: "advance", percent: DEFAULT_ADVANCE_PERCENT },
    attractions: tour.attractions,
    faqs: (tour.faq?.items ?? []).map((f) => ({ question: f.question, answer: text(f.answer) })),
    related: tour.related?.slugs ?? [],
    ...(tour.related?.title.trim() ? { relatedTitle: tour.related.title.trim().slice(0, 120) } : {}),
    tagGroups: [],
    added: [],
    enquiry: tour.enquiry,
    card: {
      includes: tour.card.includes,
      ...(tour.card.route ? { route: tour.card.route } : {}),
      ...(tour.card.summary ? { summary: tour.card.summary } : {}),
    },
    ...(Object.keys(formatted).length ? { formatted } : {}),
  };
}

/**
 * A former experience: its packages, text and links stay as they are; it is paid in full, as
 * before. Its theme lists swap names (an experience's `themes` were the Things to do page's).
 */
export function experienceToUnified(experience: Experience): UnifiedTour {
  const { themes, toursThemes, ...rest } = experience;
  // The older reviews list isn't read any more (Admin → Reviews, 15 Dec 2026).
  delete (rest as Partial<typeof rest>).reviews;
  return {
    ...rest,
    type: "experience",
    themes: toursThemes,
    thingsThemes: themes,
    payment: { mode: "full" },
    enquiry: { formTitle: "Request to book" },
    card: { includes: [] },
    added: [],
  };
}
