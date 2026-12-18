import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { experienceSchema, type Experience } from "@/content/experiences/schema";
import { getDb } from "@/server/db/prisma";
import { issueFields } from "../experiences-admin.schema";

/**
 * Experiences' own table, as the website still reads it until the switch to one tour list
 * (client decisions, 18 Dec 2026; scripts/switch-one-tour-list.ts, run right after deploy).
 * Experiences are edited in Admin → Tours now; the switch copies each into the `tours` table and
 * sets its row here to draft, after which these reads find nothing and can go (TODO.md).
 *
 * Website reads are cached ("use cache") and tagged `experiences`; the cache refreshes itself
 * every hour.
 */

/** Cache tag on every website read of experiences. */
export const EXPERIENCES_TAG = "experiences";

const SLUG = /^[a-z0-9-]+$/;

/** One published experience, or null (unknown slug, draft, or data that fails the check). */
export async function getExperience(slug: string): Promise<Experience | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(EXPERIENCES_TAG);
  if (!SLUG.test(slug)) return null;
  const doc = await getDb().experience.findUnique({ where: { slug, status: "published" }, select: { content: true } });
  if (!doc) return null;
  const parsed = experienceSchema.safeParse({ ...(doc.content as object), slug });
  if (!parsed.success) {
    // Saved data is checked on every save, so this means someone edited the database by hand.
    console.error(`[experiences] "${slug}" fails the experience check and is hidden:`, issueFields(parsed.error));
    return null;
  }
  return parsed.data;
}

/** Slugs of every published experience, A–Z. */
export async function listLiveExperienceSlugs(): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(EXPERIENCES_TAG);
  const docs = await getDb().experience.findMany({ where: { status: "published" }, select: { slug: true }, orderBy: { slug: "asc" } });
  return docs.map((d) => d.slug);
}
