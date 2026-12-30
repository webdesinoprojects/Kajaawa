/**
 * Page data model: the contract between the database, the admin and the old-site pages
 * that moved into the database (MOVE_PLAN.md, section 7).
 *
 * A page is stored in the `pages` table: `path`, `layout`, `category` and `status` are
 * columns, everything else (SEO, title, hero, blocks or body, lastUpdated) is the `content` JSON.
 * Zod checks it on every admin save, in the import script, and again on every read.
 * Safe for the browser (the admin editor will use it too).
 */
import { z } from "zod";
import { linkSectionsSchema } from "@/content/links/link-sections";
import { addedBlockSchema, addedSectionsSchema, checkAddedBlocks } from "@/content/sections/schema";
import { blogDocSchema } from "@/content/blog/schema";
import { TOUR_SLUG_PATTERN } from "@/content/tours/schema";
import { SERVICES } from "@/content/cab-booking/schema";
import { FIXED_PAGE_CATEGORIES, GUIDE_CATEGORIES, PAGE_CATEGORIES, PAGE_LAYOUTS, PAGE_PATH_PATTERN } from "./categories";
import { BADGE_ICONS, MAX_BADGES } from "./taxi-badges";

export { PAGE_PATH_PATTERN };

/** Addresses that belong to this app's own routes; a page can't take them. */
const RESERVED = /^\/(?:tours|cars|cab-search|taxi-packages|destinations|experiences|blog|api|feed|desk-7q4m9|media|search)\//;

const pagePath = z
  .string()
  .max(160)
  .regex(PAGE_PATH_PATTERN, "Use lower-case letters, numbers and dashes, with / at the start and end.")
  .refine((path) => !RESERVED.test(path), "This address belongs to another part of the site.");

const tourSlug = z.string().min(1).max(120).regex(TOUR_SLUG_PATTERN, "Use lower-case letters, numbers and dashes only.");

/** Links inside page text: our own pages, web pages, phone and email. Nothing else (no `javascript:`). */
const link = z
  .string()
  .min(1)
  .max(2000)
  .refine((href) => /^(?:\/|#|https?:\/\/|mailto:|tel:)/i.test(href), "Start the link with /, https://, mailto: or tel:.");

const imageSrc = z.string().min(1).max(500);

/** A piece of text in a paragraph, list item or FAQ answer, optionally bold or a link. */
const inlineRun = z.object({ text: z.string().max(10000), bold: z.boolean().optional(), href: link.optional() });
export type PageInlineRun = z.infer<typeof inlineRun>;

const span = z.number().int().min(1).max(20).optional();
const cell = z.object({
  text: z.string().max(1000),
  colSpan: span,
  rowSpan: span,
  href: link.optional(),
  image: z.object({ src: imageSrc, alt: z.string().max(300) }).optional(),
});
export type PageTableCell = z.infer<typeof cell>;

/** A card that links to another page (a guide, another package list…). */
const linkCard = z.object({
  title: z.string().trim().min(1).max(200),
  href: link,
  /** Card photo; null shows a placeholder. */
  image: imageSrc.nullable(),
});
export type PageLinkCard = z.infer<typeof linkCard>;

/** A vehicle on the taxi pages ("Hatchback", its price and extras, "Book Now"). */
const vehicle = z.object({
  name: z.string().trim().min(1).max(100),
  image: imageSrc.nullable(),
  price: z.string().max(100),
  lines: z.array(z.string().max(300)).max(12),
  cta: z.string().max(60),
});

/** One block of the page, in order. The page's H1 is `title`, not a block. */
const block = z.discriminatedUnion("type", [
  z.object({ type: z.literal("heading"), level: z.number().int().min(2).max(4), text: z.string().trim().min(1).max(300) }),
  z.object({ type: z.literal("p"), content: z.array(inlineRun) }),
  z.object({ type: z.literal("list"), ordered: z.boolean(), items: z.array(z.array(inlineRun)) }),
  z.object({
    type: z.literal("table"),
    caption: z.string().max(300).optional(),
    head: z.array(z.array(cell)),
    rows: z.array(z.array(cell)),
  }),
  z.object({ type: z.literal("image"), src: imageSrc, alt: z.string().max(300), caption: z.string().max(300).optional() }),
  z.object({
    type: z.literal("faq"),
    items: z.array(z.object({ question: z.string().trim().min(1).max(500), answer: z.array(inlineRun) })),
  }),
  z.object({ type: z.literal("button"), label: z.string().trim().min(1).max(100), href: link }),
  /**
   * Tour cards, by tour slug, in order. Each card's title, photo, duration, price (and,
   * for `package`, route, short description and includes) come from the tour itself.
   * Unpublished tours are left out on the website.
   * - `rail`: a row of small cards.
   * - `package`: the big cards of a package list, each with the page's `place` label.
   */
  z.object({
    type: z.literal("tours"),
    title: z.string().trim().min(1).max(200).optional(),
    layout: z.enum(["rail", "package"]),
    place: z.string().trim().min(1).max(100).optional(),
    slugs: z.array(tourSlug).max(24),
  }),
  /** A row of cards that link to other pages. */
  z.object({ type: z.literal("cards"), title: z.string().trim().min(1).max(200).optional(), items: z.array(linkCard).max(24) }),
  /** A section staff added between two headings (30 Dec 2026): cards for any pages, or text with a photo. */
  addedBlockSchema,
  /** Vehicle cards (taxi pages only). */
  z.object({ type: z.literal("vehicles"), title: z.string().trim().min(1).max(200).optional(), items: z.array(vehicle).max(12) }),
]);
export type PageBlock = z.infer<typeof block>;
export const PAGE_BLOCK_TYPES = [
  "heading",
  "p",
  "list",
  "table",
  "image",
  "faq",
  "button",
  "tours",
  "cards",
  "added",
  "vehicles",
] as const satisfies readonly PageBlock["type"][];

/** The page as the website and the admin see it. The database keeps all but `path`, `layout` and `category` in `content`. */
export const pageSchema = z
  .object({
    path: pagePath,
    layout: z.enum(PAGE_LAYOUTS),
    category: z.enum(PAGE_CATEGORIES),
    seo: z.object({
      title: z.string().trim().min(1).max(200),
      description: z.string().trim().min(1).max(500),
      /** As the old page had it ("index, follow, max-image-preview:large…"); absent means index, follow. */
      robots: z.string().max(200).optional(),
      /** Share photo; absent uses the hero photo. */
      image: z.object({ src: imageSrc, alt: z.string().max(300) }).optional(),
    }),
    /** The page's H1, shown in the hero and the breadcrumb. */
    title: z.string().trim().min(1).max(200),
    /** Hero photo, also the link-preview photo; null shows the plain hero. */
    hero: z.object({ src: imageSrc, alt: z.string().max(300) }).nullable(),
    blocks: z.array(block),
    /** Sections staff added between the page's own (30 Dec 2026); their places: features/pages/page-slots.ts. */
    added: addedSectionsSchema,
    /**
     * The link sections at the end of the page (29 Dec 2026). Absent: the page wasn't saved
     * since; its links are still the last blocks (link-sections.ts).
     */
    linkSections: linkSectionsSchema.optional(),
    /** Company and legal pages: written in the Word-style editor instead of blocks. */
    body: blogDocSchema.optional(),
    /** Legal pages: "Last updated", as YYYY-MM-DD. */
    lastUpdated: z.iso.date().optional(),
    /** The "Our Taxi Service" strip above the footer (21 Dec 2026). Unset = shown, as before. */
    taxiLinks: z.boolean().optional(),
    /**
     * The home page's photo-card rows this page is in ("Our Camping Tours"), by row id
     * (Admin → Home page), and its card there: its own title and hero photo unless these
     * are set (decided 15 Dec 2026). Absent: on no row.
     */
    home: z
      .object({
        rows: z.array(z.string().regex(/^[a-z0-9-]+$/).max(60)).max(12),
        /** Shorter card title ("Arunachal Tour Packages"); empty: the page's title. */
        title: z.string().trim().min(1).max(80).optional(),
        /** Card photo; empty: the hero photo. */
        image: imageSrc.optional(),
      })
      .optional(),
    /**
     * Taxi pages: what the Cabs search form at the top opens on and fills in. Absent: the
     * page's old fixed setting (taxi-pages.ts), so pages saved before this keep it.
     * Names must match the cities and airports in Cab fares; `loc` is a package location id.
     */
    bookingBox: z
      .object({
        tab: z.enum(SERVICES),
        trip: z.enum(["oneway", "round"]).optional(),
        dir: z.enum(["from", "to"]).optional(),
        from: z.string().trim().min(1).max(100).optional(),
        to: z.string().trim().min(1).max(100).optional(),
        city: z.string().trim().min(1).max(100).optional(),
        loc: z.string().trim().min(1).max(60).optional(),
      })
      .optional(),
    /**
     * Taxi pages: the cab cards from Admin → Cab fares, like a cab page's "taxi fare & cab
     * options" (client request, 20 Dec 2026), for what the Cabs search form opens on. They
     * take the place of the old vehicle cards. Absent: shown, with the automatic title.
     */
    cabCards: z
      .object({
        show: z.boolean().default(true),
        /** Empty: "Shillong taxi fare & cab options" and the like. */
        title: z.string().trim().min(1).max(200).optional(),
      })
      .optional(),
    /**
     * Taxi pages: the labels above the first heading ("No Hidden Charges", with an icon),
     * edited in Top of the page (client request, 20 Dec 2026). Absent: taken from the
     * content's first short lines, as pages saved before then have them (taxi-badges.ts).
     */
    badges: z
      .array(z.object({ text: z.string().trim().min(1, "Type the label.").max(60, "At most 60 characters."), icon: z.enum(BADGE_ICONS) }))
      .max(MAX_BADGES, `At most ${MAX_BADGES} labels.`)
      .optional(),
  })
  .superRefine((page, ctx) => {
    if (page.body && !FIXED_PAGE_CATEGORIES.includes(page.category)) {
      ctx.addIssue({ code: "custom", path: ["body"], message: "Only company and legal pages use the Word-style editor." });
    }
    if (page.body && page.blocks.length) ctx.addIssue({ code: "custom", path: ["blocks"], message: "This page's text is in the Word-style editor." });
    if ((page.layout === "taxi") !== (page.category === "taxi")) {
      ctx.addIssue({ code: "custom", path: ["layout"], message: "Taxi pages, and only they, use the taxi layout." });
    }
    if (page.badges?.length && page.layout !== "taxi") {
      ctx.addIssue({ code: "custom", path: ["badges"], message: "Labels are for taxi pages only." });
    }
    if (GUIDE_CATEGORIES.includes(page.category) && !page.hero) {
      ctx.addIssue({ code: "custom", path: ["hero"], message: "Guides need a hero photo: it is their card on the home page." });
    }
    checkAddedBlocks(page.blocks, ctx);
    page.blocks.forEach((b, i) => {
      if (b.type === "vehicles" && page.layout !== "taxi") {
        ctx.addIssue({ code: "custom", path: ["blocks", i], message: "Vehicle cards are for taxi pages only." });
      }
      if (b.type !== "tours") return;
      if (b.place && b.layout !== "package") ctx.addIssue({ code: "custom", path: ["blocks", i, "place"], message: "Only big package cards show a place." });
      const seen = new Set<string>();
      b.slugs.forEach((slug, j) => {
        if (seen.has(slug)) ctx.addIssue({ code: "custom", path: ["blocks", i, "slugs", j], message: "Already in the list." });
        seen.add(slug);
      });
    });
  });
export type Page = z.infer<typeof pageSchema>;
