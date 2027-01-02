import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { z } from "zod";
import homeSnapshot from "@/content/home.snapshot.json";
import { contactLinks } from "@/content/settings/contact";
import { defaultAttractionsIndex, defaultHome, defaultSite, defaultThingsIndex, defaultToursIndex } from "@/content/settings/defaults";
import { defaultLabels, labelsSchema, type Label } from "@/content/labels/schema";
import { defaultThemeLists, themeListsSchema, type ThemeLists } from "@/content/themes/schema";
import { blogCategoriesSchema, defaultBlogCategories, type BlogCategory } from "@/content/blog/categories";
import { destinationIndexSchema, homeSchema, SETTING_KEYS, siteSchema, toursIndexSchema, type DestinationIndexSettings, type HomeSettings, type SiteSettings, type ToursIndexSettings } from "@/content/settings/schema";
import { previewOverrides } from "@/features/live-preview/server/preview-override";
import { getDb } from "@/server/db/prisma";

/**
 * The home page, the /tours/ page's text and the site-wide settings, from
 * `content_settings`. Website reads are cached ("use cache") and tagged; the admin
 * expires the tag on every save, and the cache refreshes itself every hour.
 *
 * The site settings are read by the footer, floating buttons and forms on every page.
 * If a setting is missing, or the database can't be read, the old site's values
 * (content/settings/defaults.ts) are shown, so no page ever fails for it. A failed read
 * is not cached.
 */

/** Cache tags. */
export const SITE_TAG = "site-settings";
export const HOME_TAG = "home-settings";
/** The labels list (Admin → Labels): read by every page that shows tour, experience or attraction cards. */
export const LABELS_TAG = "labels";
/** The theme lists (Admin → Themes): read by the pages that filter tours, experiences and attractions by theme. */
export const THEMES_TAG = "themes";
/** The blog categories list (Admin → Blog categories): read by the blog pages and the post editor. */
export const BLOG_CATEGORIES_TAG = "blog-categories";

async function readSetting(key: string, tag: string): Promise<unknown> {
  "use cache";
  cacheLife("hours");
  cacheTag(tag);
  const row = await getDb().contentSetting.findUnique({ where: { key }, select: { content: true } });
  return row?.content ?? null;
}

/** Not cached: for code that runs outside the website (the job worker). */
async function readSettingFresh(key: string): Promise<unknown> {
  const row = await getDb().contentSetting.findUnique({ where: { key }, select: { content: true } });
  return row?.content ?? null;
}

async function setting<T>(key: string, tag: string, schema: z.ZodType<T>, fallback: T, fresh = false): Promise<T> {
  let stored: unknown;
  try {
    stored = fresh ? await readSettingFresh(key) : await readSetting(key, tag);
  } catch (error) {
    console.error(`[settings] Could not read "${key}"; showing the old site's values:`, error);
    return fallback;
  }
  if (stored === null) return fallback;
  const parsed = schema.safeParse(stored);
  if (parsed.success) return parsed.data;
  console.error(`[settings] "${key}" fails its check; showing the old site's values:`, parsed.error.issues[0]);
  return fallback;
}

export const getSiteSettings = (): Promise<SiteSettings> => setting(SETTING_KEYS.site, SITE_TAG, siteSchema, defaultSite);
/** (Inside the admin's live preview: the unsaved ones.) */
export const getHomeSettings = async (): Promise<HomeSettings> => previewOverrides().home ?? setting(SETTING_KEYS.home, HOME_TAG, homeSchema, defaultHome);
export const getToursIndexSettings = async (): Promise<ToursIndexSettings> => previewOverrides().toursIndex ?? setting(SETTING_KEYS.toursIndex, HOME_TAG, toursIndexSchema, defaultToursIndex);
export const getAttractionsIndexSettings = async (): Promise<DestinationIndexSettings> =>
  previewOverrides().attractionsIndex ?? setting(SETTING_KEYS.attractionsIndex, HOME_TAG, destinationIndexSchema, defaultAttractionsIndex);
export const getThingsIndexSettings = async (): Promise<DestinationIndexSettings> =>
  previewOverrides().thingsIndex ?? setting(SETTING_KEYS.thingsIndex, HOME_TAG, destinationIndexSchema, defaultThingsIndex);
/** Every label, in the admin's order (the starting list until the admin saves one). */
export const getLabels = async (): Promise<Label[]> => (await setting(SETTING_KEYS.labels, LABELS_TAG, labelsSchema, defaultLabels)).labels;
/**
 * The three theme lists (tours, experiences, attractions; Admin → Themes, 15 Dec 2026), in
 * the admin's order (the starting lists until the admin saves them). Same cache tag as the
 * old shared list, so a save refreshes every page that filters by theme.
 */
export const getThemeLists = (): Promise<ThemeLists> => setting(SETTING_KEYS.themeLists, THEMES_TAG, themeListsSchema, defaultThemeLists);
/** Every blog category, in the admin's order (the starting list until someone saves one). */
export const getBlogCategories = async (): Promise<BlogCategory[]> =>
  (await setting(SETTING_KEYS.blogCategories, BLOG_CATEGORIES_TAG, blogCategoriesSchema, defaultBlogCategories)).categories;

/**
 * The default share photo, for pages with none of their own. The old site's photo also
 * gives its size, as that page did.
 */
export async function getShareImage(): Promise<{ url: string; alt: string; width?: number; height?: number }> {
  const { shareImage } = await getSiteSettings();
  const { hero } = homeSnapshot;
  return { url: shareImage.src, alt: shareImage.alt, ...(shareImage.src === hero.src && { width: hero.width, height: hero.height }) };
}

/**
 * The contact details, read fresh (no cache). For the job worker (`npm run worker`),
 * which runs outside Next.js, where the cached read is not available.
 */
export async function getFreshContact() {
  const site = await setting(SETTING_KEYS.site, SITE_TAG, siteSchema, defaultSite, true);
  return { ...contactLinks(site), details: site.contact };
}

/** The contact details and the links made from them. */
export async function getContact() {
  const site = await getSiteSettings();
  return { ...contactLinks(site), details: site.contact };
}
