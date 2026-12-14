/**
 * The home page, the /tours/ page's text and the site-wide settings (MOVE_PLAN.md 13.3),
 * each one `content_settings` row. Checked on every save, in the import script, and again
 * on every read. Safe for the browser.
 */
import { z } from "zod";

export const SETTING_KEYS = { home: "home", toursIndex: "tours.index", site: "site", labels: "labels", themes: "themes" } as const;

const photoSrc = z
  .string()
  .max(500)
  .regex(/^(\/media\/|https:\/\/res\.cloudinary\.com\/)/, "Choose a photo from the gallery, or use an address starting /media/.");
const photo = z.object({ src: photoSrc, alt: z.string().max(300) });
export type SettingPhoto = z.infer<typeof photo>;

const slug = z.string().min(1).max(120).regex(/^[a-z0-9-]+$/, "Small letters, numbers and dashes only.");
/** A page of this site, e.g. "/cars/shillong-to-dawki-cabs/". */
const sitePath = z.string().max(160).regex(/^\/(?!\/)[a-z0-9/-]*$/, "A page address on this site, starting with /.");
const title = z.string().trim().min(1, "Give it a title.").max(80);
const seo = z.object({ title: z.string().trim().min(1, "Search engines need a title.").max(200), description: z.string().trim().min(1, "Search engines need a description.").max(500) });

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
});
export type SiteSettings = z.infer<typeof siteSchema>;

// ─── Home page ───────────────────────────────────────────────────────────────

const uniqueTitles = (rows: { title: string }[]) => new Set(rows.map((r) => r.title)).size === rows.length;

const tourRow = z.object({ title, tours: z.array(slug).max(24) });

export const homeSchema = z.object({
  seo,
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
  /** Rows of cards that link to pages, each card with its own short title and photo. */
  pageRows: z
    .array(z.object({ title, cards: z.array(z.object({ title, href: sitePath, image: photoSrc.nullable() })).max(24) }))
    .max(8)
    .refine(uniqueTitles, "Two rows have the same title."),
  /** Titles of the three automatic guide sections. */
  guideTitles: z.object({ tourism: title, placesToVisit: title, thingsToDo: title }),
  cabServices: z.object({ title, links: z.array(z.object({ label: title, href: sitePath })).max(24) }),
});
export type HomeSettings = z.infer<typeof homeSchema>;

// ─── /tours/ ─────────────────────────────────────────────────────────────────

export const toursIndexSchema = z.object({ seo, heading: title });
export type ToursIndexSettings = z.infer<typeof toursIndexSchema>;
