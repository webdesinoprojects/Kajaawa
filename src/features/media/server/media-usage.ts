import "server-only";
import { GALLERY_PHOTO_ADDRESS } from "@/ui/upload-photos";
import { ADMIN_PATHS } from "@/config/admin";
import { FIXED_PAGE_CATEGORIES } from "@/content/pages/categories";
import { getDb } from "@/server/db/prisma";
import type { MediaUse } from "../media-admin.types";

/**
 * Where each photo is used. Content stores a photo by its address, so this reads the
 * saved content of tours, experiences, destinations, attractions, cab pages, pages and the single
 * settings records (drafts included) and collects every value that is a photo address.
 *
 * Read fresh on every call, never cached: deleting a photo depends on it.
 *
 * Not looked at: photos fixed in the code (the background film's still). They are old-site
 * files, which can't be deleted anyway.
 */

const PHOTO_ADDRESS = GALLERY_PHOTO_ADDRESS;

/** What the top-level key holding a photo is called on screen. */
const PLACES: Record<string, string> = {
  hero: "main photo",
  cover: "cover photo",
  body: "in the text",
  intro: "in the text",
  outro: "in the text",
  heroPhotos: "top photos",
  introPhotos: "intro photos",
  home: "home page card",
  shareImage: "share photo",
  gallery: "photos",
  seo: "share photo",
  card: "card",
  blocks: "in the text",
  sections: "in the text",
  attractions: "attractions",
};

const SETTING_NAMES: Record<string, string> = { "cabs.index": "The /cars/ page", "blog.index": "The /blog/ page", home: "The home page", site: "Site settings" };
const SETTING_LINKS: Record<string, string> = { "cabs.index": `${ADMIN_PATHS.cabPages}cars-page/`, home: ADMIN_PATHS.homePage, site: ADMIN_PATHS.siteSettings };

/** Photo address → the places it is used (one entry per record and part of the record). */
export type UsageMap = Map<string, MediaUse[]>;

export async function findPhotoUses(): Promise<UsageMap> {
  const db = getDb();
  const [tours, experiences, destinations, cabPages, pages, settings, posts, attractions] = await Promise.all([
    db.tour.findMany({ select: { id: true, slug: true, title: true, content: true }, orderBy: { title: "asc" } }),
    db.experience.findMany({ select: { id: true, slug: true, title: true, content: true }, orderBy: { title: "asc" } }),
    db.destination.findMany({ select: { id: true, name: true, content: true }, orderBy: { name: "asc" } }),
    db.cabPage.findMany({ select: { id: true, title: true, content: true }, orderBy: { title: "asc" } }),
    db.page.findMany({ select: { id: true, title: true, category: true, content: true }, orderBy: { title: "asc" } }),
    db.contentSetting.findMany({ select: { key: true, content: true }, orderBy: { key: "asc" } }),
    db.blogPost.findMany({ select: { id: true, title: true, content: true }, orderBy: { title: "asc" } }),
    // Attractions are their own records since 16 Dec 2026 (Admin → Attractions).
    db.attraction.findMany({ select: { id: true, name: true, content: true }, orderBy: { name: "asc" } }),
  ]);

  const uses: UsageMap = new Map();
  const add = (content: unknown, record: string, href: string | null) => {
    const seen = new Set<string>();
    walk(content, "", (url, part) => {
      const label = part ? `${record} (${PLACES[part] ?? part})` : record;
      const key = `${url}\n${label}`;
      if (seen.has(key)) return;
      seen.add(key);
      const list = uses.get(url);
      if (list) list.push({ label, href });
      else uses.set(url, [{ label, href }]);
    });
  };

  for (const r of tours) add(r.content, `${(r.content as { type?: unknown } | null)?.type === "experience" ? "Experience" : "Tour"}: ${r.title}`, `${ADMIN_PATHS.tours}${r.id}/`);
  // Experiences are in Admin → Tours since 18 Dec 2026; one not moved yet is still listed from its own table.
  for (const r of experiences) if (!tours.some((t) => t.slug === r.slug)) add(r.content, `Experience: ${r.title}`, `${ADMIN_PATHS.experiences}${r.id}/`);
  for (const r of destinations) add(r.content, `Destination: ${r.name}`, `${ADMIN_PATHS.destinations}${r.id}/`);
  for (const r of attractions) add(r.content, `Attraction: ${r.name}`, `${ADMIN_PATHS.attractions}${r.id}/`);
  for (const r of cabPages) add(r.content, `Cab page: ${r.title}`, `${ADMIN_PATHS.cabPages}${r.id}/`);
  for (const r of pages) {
    const base = FIXED_PAGE_CATEGORIES.includes(r.category) ? ADMIN_PATHS.companyPages : ADMIN_PATHS.pages;
    add(r.content, `Page: ${r.title}`, `${base}${r.id}/`);
  }
  for (const r of posts) add(r.content, `Blog post: ${r.title}`, `${ADMIN_PATHS.blog}${r.id}/`);
  for (const r of settings) {
    const name = SETTING_NAMES[r.key] ?? `Setting: ${r.key}`;
    add(r.content, name, SETTING_LINKS[r.key] ?? null);
  }
  return uses;
}

/** Calls `found` for every photo address inside `value`, with the top-level key it sits under. */
function walk(value: unknown, part: string, found: (url: string, part: string) => void): void {
  if (typeof value === "string") {
    if (PHOTO_ADDRESS.test(value)) found(value, part);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) walk(item, part, found);
    return;
  }
  if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) walk(item, part || key, found);
  }
}
