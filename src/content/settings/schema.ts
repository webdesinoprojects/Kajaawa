/**
 * The home page, the /tours/ page's text and the site-wide settings (MOVE_PLAN.md 13.3),
 * each one `content_settings` row. Checked on every save, in the import script, and again
 * on every read. Safe for the browser.
 */
import { z } from "zod";
import { GALLERY_PHOTO_ADDRESS, GALLERY_PHOTO_MESSAGE } from "@/ui/upload-photos";
import { ICON_LINK_DEFAULTS, LINK_ICONS } from "./icon-links";
import { addedSectionsSchema } from "@/content/sections/schema";
import { labelIdFrom } from "@/content/labels/schema";

export const SETTING_KEYS = { home: "home", toursIndex: "tours.index", attractionsIndex: "attractions.index", thingsIndex: "things.index", site: "site", labels: "labels", themes: "themes", themeLists: "themes.lists", blogCategories: "blog.categories" } as const;

const photoSrc = z
  .string()
  .max(500)
  .regex(GALLERY_PHOTO_ADDRESS, GALLERY_PHOTO_MESSAGE);
const photo = z.object({ src: photoSrc, alt: z.string().max(300) });
export type SettingPhoto = z.infer<typeof photo>;

const slug = z.string().min(1).max(120).regex(/^[a-z0-9-]+$/, "Small letters, numbers and dashes only.");
/** A page of this site, e.g. "/cars/shillong-to-dawki-cabs/". */
const sitePath = z.string().max(160).regex(/^\/(?!\/)[a-z0-9/-]*$/, "A page address on this site, starting with /.");
const title = z.string().trim().min(1, "Give it a title.").max(80);
const seo = z.object({ title: z.string().trim().min(1, "Search engines need a title.").max(200), description: z.string().trim().min(1, "Search engines need a description.").max(500), image: photo.optional() });

// ─── Site-wide settings ──────────────────────────────────────────────────────

const phone = z
  .string()
  .trim()
  .max(30)
  .refine((v) => /^\+?[0-9 ()-]+$/.test(v) && v.replace(/\D/g, "").length >= 10, "Type the number with its country code, e.g. +91-6033114867.");

export const SOCIAL_NETWORKS = ["facebook", "twitter", "instagram", "youtube"] as const;

export const siteSchema = z.object({
  /** Must match the Google Business Profile listing exactly (local search). */
  contact: z.object({
    name: z.string().trim().min(1).max(100),
    street: z.string().trim().min(1).max(200),
    city: z.string().trim().min(1).max(80),
    region: z.string().trim().min(1).max(80),
    postalCode: z.string().trim().min(1).max(20),
    country: z.string().trim().length(2),
    phone,
    whatsapp: phone,
    email: z.email().max(200),
  }),
  social: z.array(z.object({ network: z.enum(SOCIAL_NETWORKS), href: z.url({ protocol: /^https$/ }).max(300) })).max(8),
  copyright: z.string().trim().min(1).max(100),
  /** The photo shown when a page with none of its own is shared. */
  shareImage: photo,
  /**
   * "Our Taxi Service": the links just above the footer on the old site's pages, the home page,
   * /cars/ and tour pages (made editable 19 Dec 2026). Missing (saved before then) = the old
   * site's fixed list (home.snapshot.json); no links = the strip is hidden.
   */
  taxiLinks: z
    .object({
      title: z.string().trim().min(1, "Type the title.").max(80, "At most 80 characters."),
      links: z
        .array(
          z.object({
            label: z.string().trim().min(1, "Type the link text.").max(80, "At most 80 characters."),
            href: z.string().trim().min(1, "Pick a page.").max(300).regex(/^\//, "Pick a page of this site."),
          }),
        )
        .max(20, "At most 20 links."),
    })
    .optional(),
  /**
   * The strip on /destinations/, which has no editor of its own (21 Dec 2026). Every other
   * page has its own switch in its editor. Unset = shown, as before.
   */
  destinationsTaxiLinks: z.boolean().optional(),
  /** The sections staff added on the lists with no editor of their own (30 Dec 2026): above and below the list. */
  listPages: z.object({ destinations: addedSectionsSchema, taxiPackages: addedSectionsSchema }).default({ destinations: [], taxiPackages: [] }),
});
export type SiteSettings = z.infer<typeof siteSchema>;

// ─── Home page ───────────────────────────────────────────────────────────────

const uniqueTitles = (rows: { title: string }[]) => new Set(rows.map((r) => r.title)).size === rows.length;

const tourRow = z.object({ title, tours: z.array(slug).max(24) });

/**
 * The home page's small texts that used to be fixed in the code (made editable 15 Dec
 * 2026), with the wording the page has always had. Settings saved before then don't have
 * them, so each group falls back to these.
 */
export const HOME_TEXT_DEFAULTS = {
  hero: {
    enquiryButton: "Send Enquiry",
    whatsappLabel: "WhatsApp Us:",
    searchHints: ["Search destinations…", "Search cabs…", "Search tours…", "Search experiences…", "Search attractions…"],
    searchButton: "Search",
    filmDescription: "Snow-capped mountains above the valleys",
  },
  readMore: { more: "Read more", less: "Read less" },
  findBanner: { title: "Couldn't find what you're looking for?", text: "Tell us your plan and we'll call you back.", button: "Talk to us" },
  /** "Why choose us" above Our Cab Services (client request, 19 Dec 2026), from the About us page's list. */
  why: {
    title: "Why travel with Kajaawa",
    reasons: [
      { title: "24/7 support", text: "Someone from our local team is a call away before and throughout your trip." },
      { title: "Comfortable cabs", text: "Clean, well-kept cabs and taxi packages for every kind of trip, one way or round trip." },
      { title: "Transparent pricing", text: "Fair fares agreed up front, with no hidden charges added later." },
      { title: "Local expertise", text: "Drivers and guides who live in Meghalaya and know every road, viewpoint and village." },
    ],
  },
  /** The reviews band (client request, 19 Dec 2026): every published review in Admin → Reviews. */
  reviews: { show: true, title: "What travellers say about Kajaawa" },
};

/** The film that has always played under the home page's top (its files are in public/media/home). */
export const HOME_FILM_DEFAULTS = {
  film: "/media/home/hero-mountains.mp4",
  /** The same film, smaller, offered first while the address is still the standard one. */
  webm: "/media/home/hero-mountains.webm",
  poster: "/media/home/hero-mountains-poster.webp",
};

/** A film's address: a file on this site ("/media/…") or a direct https link to an .mp4 or .webm. */
const filmAddress = z
  .string()
  .trim()
  .max(500)
  .regex(/^(\/(?!\/)\S+|https:\/\/\S+)\.(mp4|webm)(\?\S*)?$/i, "A film address ending in .mp4 or .webm: a file on this site (starting with /) or a link starting with https://.");

const shortText = (max: number) => z.string().trim().min(1, "Type the text.").max(max, `At most ${max} characters.`);

/** A home photo-card row's id ("our-camping-tours"): what pages store when they tick it. Never changes once saved. */
export const HOME_ROW_ID = /^[a-z0-9-]+$/;

/**
 * A row of photo cards that open pages ("Our Camping Tours"). Which pages it shows is ticked
 * on each page (Admin → Pages, `home.rows`); `order` is the order arranged here, page
 * addresses, unarranged ones first (decided 15 Dec 2026).
 */
/**
 * A card picked into a home row by page search (client request, 19 Dec 2026): the page it
 * opens; its own title and photo are optional, otherwise the page's own are shown. A page that
 * isn't live hides its card.
 */
const rowPick = z.object({
  href: sitePath,
  title: z.string().trim().min(1, "Type the title, or untick it.").max(80).optional(),
  image: photo.optional(),
});
export type HomeRowPick = z.infer<typeof rowPick>;

const pageRow = z.object({
  id: z.string().regex(HOME_ROW_ID).max(60),
  title,
  /**
   * Before 19 Dec 2026: the order of the pages that tick the row. Kept equal to `picks`' pages
   * so the live site (older code, same database) keeps its order until the switch.
   */
  order: z.array(sitePath).max(200),
  /** The row's cards, picked in Admin → Home (19 Dec 2026). Absent = not switched yet: filled from the pages' ticks. */
  picks: z.array(rowPick).max(40).optional(),
});
export type HomePageRow = z.infer<typeof pageRow>;

/**
 * Stored home settings from before 15 Dec 2026 had typed cards (`pageRows[].cards`) and
 * three automatic guide rows (`guideTitles`). Read as the new rows, so the site keeps
 * working until the switch-over (scripts/switch-home-rows.ts) has ticked the pages. Rows
 * typed in the admin without an id get one from their title.
 */
function withRowIds(value: unknown) {
  if (!value || typeof value !== "object") return value;
  const home = { ...(value as Record<string, unknown>) } as Record<string, unknown> & { pageRows?: unknown; guideTitles?: unknown };
  if (!Array.isArray(home.pageRows)) return value;
  // A row with picked cards keeps `order` in step with them (see pageRow).
  home.pageRows = (home.pageRows as unknown[]).map((r) =>
    r && typeof r === "object" && Array.isArray((r as { picks?: unknown }).picks)
      ? { ...r, order: ((r as { picks: { href?: unknown }[] }).picks).map((p) => p?.href) }
      : r,
  );
  const rows = home.pageRows as { id?: unknown; title?: unknown; order?: unknown; cards?: { href?: unknown }[] }[];
  const guides = home.guideTitles as Record<string, unknown> | undefined;
  const old = guides
    ? [
        { id: "tourism", title: guides.tourism, order: [] },
        { id: "places-to-visit", title: guides.placesToVisit, order: [] },
        { id: "things-to-do", title: guides.thingsToDo, order: [] },
      ]
    : [];
  const all = [...old, ...rows.map((r) => (r && typeof r === "object" && !("order" in r) && Array.isArray(r.cards) ? { id: r.id, title: r.title, order: r.cards.map((c) => c?.href) } : r))];
  const taken = new Set(all.map((r) => r?.id).filter((id): id is string => typeof id === "string" && HOME_ROW_ID.test(id)));
  const rest = { ...home };
  delete rest.guideTitles;
  return {
    ...rest,
    pageRows: all.map((r) => {
      if (!r || typeof r !== "object" || (typeof r.id === "string" && r.id)) return r;
      const base = labelIdFrom(String(r.title ?? "")) || "row";
      let id = base;
      for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
      taken.add(id);
      return { ...r, id };
    }),
  };
}

/** The notification bar's colours: site colours only, each readable with its text. */
export const NOTICE_COLOURS = ["dark", "green", "mint"] as const;
export type NoticeColour = (typeof NOTICE_COLOURS)[number];

/** The most destinations in the home page's "Top destinations". */
export const MAX_TOP_DESTINATIONS = 20;
export const TOP_DESTINATIONS_TITLE = "Top destinations";

const optionalDay = z.union([z.literal(""), z.iso.date("Pick a date.")]).default("");

/** One line of the notification bar: "Festive Sale · Save up to 40% on your trip · View offers". */
const notice = z
  .object({
    bold: z.string().trim().max(40, "At most 40 characters.").default(""),
    text: shortText(140),
    link: z.object({ label: shortText(30), href: z.string().max(160).regex(/^\/(?!\/)[a-z0-9/-]*$/, "Pick a page.") }).optional(),
    /** First and last day it shows (India time); empty = no limit. */
    from: optionalDay,
    until: optionalDay,
  })
  .refine((n) => !n.from || !n.until || n.from <= n.until, { path: ["until"], message: "The last day is before the first day." });

export const homeSchema = z.preprocess(withRowIds, z.object({
  seo,
  /** The "Our Taxi Service" strip above the footer (21 Dec 2026). Unset = shown, as before. */
  taxiLinks: z.boolean().optional(),
  /** The big heading, four short lines, each drawn its own way. */
  headline: z.array(z.string().trim().min(1).max(18, "At most 18 letters, so the line fits.")).length(4),
  /** The first sits under the heading, the second is the large statement, the rest follow it. */
  intro: z.array(z.string().trim().min(1).max(1000)).min(2).max(12),
  heroPhotos: z.array(photo).length(3),
  introPhotos: z.array(photo).length(2),
  /** The tabbed rows of tour cards, by tour slug. */
  tourRows: z.array(tourRow).max(8).refine(uniqueTitles, "Two rows have the same title."),
  /** The single-activity tours, in their own dark section. */
  dayTours: tourRow,
  /** The rows of photo cards that open pages, in page order; pages tick the rows they are in. */
  pageRows: z
    .array(pageRow)
    .max(12)
    .refine(uniqueTitles, "Two rows have the same title.")
    .refine((rows) => new Set(rows.map((r) => r.id)).size === rows.length, "Two rows have the same id."),
  cabServices: z.object({ title, links: z.array(z.object({ label: title, href: sitePath })).max(24) }),
  /**
   * The top of the page's search bar and film description (screen readers only). `enquiryButton` and
   * `whatsappLabel` aren't shown since 29 Dec 2026 (icon links took their place); kept for older code.
   */
  heroTexts: z
    .object({
      enquiryButton: shortText(30),
      whatsappLabel: shortText(30),
      searchHints: z.array(shortText(40)).min(1, "Keep at least one hint.").max(8),
      searchButton: shortText(20),
      filmDescription: shortText(200),
    })
    .default(HOME_TEXT_DEFAULTS.hero),
  /** Phones: the intro's "Read more" / "Read less" button. */
  readMore: z.object({ more: shortText(30), less: shortText(30) }).default(HOME_TEXT_DEFAULTS.readMore),
  /** The "Couldn't find what you're looking for?" banner that opens the enquiry form. */
  findBanner: z.object({ title: shortText(80), text: shortText(160), button: shortText(30).default(HOME_TEXT_DEFAULTS.findBanner.button) }).default(HOME_TEXT_DEFAULTS.findBanner),
  /** "Why choose us" above Our Cab Services, like the destination pages'. No reasons = hidden. Settings saved before 19 Dec 2026 get the defaults. */
  why: z
    .object({
      title,
      reasons: z.array(z.object({ title: shortText(80), text: shortText(400) })).max(8),
    })
    .default(HOME_TEXT_DEFAULTS.why),
  /** The looping film under the top of the page (client request, 19 Dec 2026). Off: the page goes straight on without it. Settings saved before then keep it. */
  showHeroFilm: z.boolean().default(true),
  /**
   * What plays there (client request, 19 Dec 2026): a film (its address and the photo shown
   * while it loads) or one photo. Settings saved before then keep the mountain film.
   */
  heroMedia: z
    .preprocess(
      // A photo left over from "One photo" (or an empty photo box) isn't kept while a film is chosen.
      (raw) => {
        if (!raw || typeof raw !== "object") return raw;
        const m = raw as { kind?: unknown; photo?: { src?: unknown } };
        return m.kind === "photo" && m.photo?.src ? m : { ...m, photo: undefined };
      },
      z.object({
      kind: z.enum(["film", "photo"]),
      film: filmAddress,
      /** Shown while the film loads, and when it can't play. */
      poster: photoSrc,
      /** The photo shown instead of a film; an empty description = the Gallery's. */
      photo: z.object({ src: photoSrc, alt: z.string().max(300).default("") }).optional(),
    })
    .superRefine((m, ctx) => {
      if (m.kind === "photo" && !m.photo?.src) ctx.addIssue({ code: "custom", path: ["photo", "src"], message: "Pick the photo." });
    }),
    )
    .default({ kind: "film", film: HOME_FILM_DEFAULTS.film, poster: HOME_FILM_DEFAULTS.poster }),
  /** The bar above the menu, on the home page only (client request, 29 Dec 2026). Off until someone switches it on. */
  notices: z.object({ show: z.boolean(), colour: z.enum(NOTICE_COLOURS), items: z.array(notice).max(6, "At most 6 notifications.") }).default({ show: false, colour: "dark", items: [] }),
  /** The icons under the search bar, each opening a page (client request, 29 Dec 2026). Settings saved before then show Destinations, Tours and Cabs.
      `image`: the staff's own icon from the Gallery, shown instead of `icon` (client request, 31 Dec 2026); "" = none. */
  iconLinks: z.array(z.object({ icon: z.enum(LINK_ICONS), image: z.union([z.literal(""), photoSrc]).optional(), label: shortText(24), href: sitePath })).max(12, "At most 12 links.").default(ICON_LINK_DEFAULTS),
  /** The row of destination cards before the film (client request, 29 Dec 2026), by destination address. None picked = hidden. */
  topDestinations: z.object({ title, picks: z.array(slug).max(MAX_TOP_DESTINATIONS) }).default({ title: TOP_DESTINATIONS_TITLE, picks: [] }),
  /** Sections staff add between the others (client request, 30 Dec 2026); their places: features/home/home-slots.ts. */
  added: addedSectionsSchema,
  /** The reviews band before "Why choose us" (client request, 19 Dec 2026). Settings saved before then show it. */
  reviews: z.object({ show: z.boolean(), title }).default(HOME_TEXT_DEFAULTS.reviews),
}));
export type HomeSettings = z.infer<typeof homeSchema>;

// ─── /tours/ ─────────────────────────────────────────────────────────────────

/**
 * The row of destination cards at the top of /tours/ (client request, 16 Dec 2026): each
 * published destination with tours, its tour count and lowest price, opening its own Tours
 * page. Its title, the line under it and the cards' order are set here; then the grid of
 * every tour, under its own title.
 */
export const TOURS_DESTINATIONS_DEFAULTS = { title: "Explore tours by destination", allTitle: "All tours" };
const toursDestinations = z
  .object({
    title: z.string().trim().min(1, "Give it a title.").max(80).default(TOURS_DESTINATIONS_DEFAULTS.title),
    /** The line under the title; empty = none. */
    text: z.string().trim().max(200).default(""),
    /** Destination addresses in the cards' order; destinations not in it yet come first, newest first. */
    order: z.array(z.string().regex(/^[a-z0-9-]+$/)).default([]),
    /** The title over the grid of every tour. */
    allTitle: z.string().trim().min(1, "Give it a title.").max(80).default(TOURS_DESTINATIONS_DEFAULTS.allTitle),
  })
  .default({ ...TOURS_DESTINATIONS_DEFAULTS, text: "", order: [] });

export const toursIndexSchema = z.object({
  seo,
  heading: title,
  destinations: toursDestinations,
  /** Sections staff added (30 Dec 2026); their places: features/settings/list-page-slots.ts. */
  added: addedSectionsSchema,
  /** The "Our Taxi Service" strip above the footer (21 Dec 2026). Unset = shown, as before. */
  taxiLinks: z.boolean().optional(),
});
export type ToursIndexSettings = z.infer<typeof toursIndexSchema>;

// ─── /attractions/ and /things-to-do/ ────────────────────────────────────────

/**
 * The pages of every attraction and of every thing to do (client request, 31 Dec 2026), like
 * /tours/: destination cards opening each one's own page of them, then every one once,
 * destinations taking turns. Each page has its own record.
 */
export const destinationIndexSchema = z.object({
  seo,
  destinations: z.object({
    /** The page's main heading. */
    title,
    /** The line under it; empty = none. */
    text: z.string().trim().max(200).default(""),
    /** Destination addresses in the cards' order; destinations not in it yet come first, newest first. */
    order: z.array(z.string().regex(/^[a-z0-9-]+$/)).default([]),
    /** The title over the grid of all of them. */
    allTitle: title,
  }),
  /** Sections staff added; their places: features/settings/list-page-slots.ts. */
  added: addedSectionsSchema,
  /** The "Our Taxi Service" strip above the footer. Unset = shown. */
  taxiLinks: z.boolean().optional(),
});
export type DestinationIndexSettings = z.infer<typeof destinationIndexSchema>;
