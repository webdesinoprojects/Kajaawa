import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { BLOG_INDEX_KEY, BLOG_SLUG_PATTERN, blogIndexSchema, blogPostSchema, type BlogDoc, type BlogIndex, type BlogNode, type BlogPost, type DestinationPostPage } from "@/content/blog/schema";
import { getDb } from "@/server/db/prisma";

/**
 * The blog as the website reads it (MOVE_PLAN.md 13.2). Posts are in PostgreSQL
 * (`blog_posts`: `slug`, `status` and copies of the title and date as columns, the rest
 * as one JSON column checked by zod on every read); the /blog/ page's own text is the
 * "blog.index" content setting. Drafts are never returned here.
 *
 * Reads are cached ("use cache") and tagged `blog`; the cache refreshes itself every
 * hour, which picks up the import script. The admin expires the tag on every change.
 */

/** Cache tag on every website read of the blog. */
export const BLOG_TAG = "blog";

/** A post as lists show it (/blog/, the feed, search). */
export type BlogCard = {
  slug: string;
  title: string;
  summary: string;
  cover: { src: string; alt: string } | null;
  author: string;
  publishedOn: string;
  minutes: number;
  /** For the category and destination pages: its category id and destination addresses. */
  category?: string;
  destinations: string[];
  /** The destination pages it shows on (as a guide or an itinerary). */
  showOn: DestinationPostPage[];
  /** A Travel Itineraries post's days, for its card in the itineraries row. */
  plan: BlogPost["plan"];
};

/** One published post, or null (unknown slug, draft, or data that fails the check). */
export async function getBlogPost(slug: string): Promise<BlogPost | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(BLOG_TAG);
  if (slug.length > 120 || !BLOG_SLUG_PATTERN.test(slug)) return null;
  const row = await getDb().blogPost.findUnique({ where: { slug, status: "published" }, select: { slug: true, content: true } });
  return row ? parsePost(row) : null;
}

/** Every published post's card, newest first. */
export async function listBlogCards(): Promise<BlogCard[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(BLOG_TAG);
  const rows = await getDb().blogPost.findMany({
    where: { status: "published" },
    select: { slug: true, content: true },
    // The id (UUID v7, in time order) keeps posts of the same day in a fixed order.
    orderBy: [{ publishedOn: "desc" }, { id: "desc" }],
  });
  return rows.flatMap((row) => {
    const post = parsePost(row);
    if (!post) return [];
    const { slug, title, summary, cover, author, publishedOn, category, destinations, showOn, plan } = post;
    return [{ slug, title, summary, cover, author, publishedOn, minutes: readingMinutes(post.body), ...(category && { category }), destinations, showOn, plan }];
  });
}

/** Slugs of every published post. */
export async function listLiveBlogSlugs(): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(BLOG_TAG);
  const rows = await getDb().blogPost.findMany({ where: { status: "published" }, select: { slug: true }, orderBy: { publishedOn: "desc" } });
  return rows.map((r) => r.slug);
}

/** The /blog/ page's own text, or null if it hasn't been imported. */
export async function getBlogIndex(): Promise<BlogIndex | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(BLOG_TAG);
  const row = await getDb().contentSetting.findUnique({ where: { key: BLOG_INDEX_KEY }, select: { content: true } });
  if (!row) return null;
  const parsed = blogIndexSchema.safeParse(row.content);
  if (!parsed.success) {
    console.error("[blog] The /blog/ page text fails the check:", parsed.error.issues[0]);
    return null;
  }
  return parsed.data;
}

/** Minutes to read at 200 words a minute, at least 1. */
export function readingMinutes(body: BlogDoc): number {
  const words = (nodes: BlogNode[]): number =>
    nodes.reduce((total, node) => {
      if (node.type === "paragraph" || node.type === "heading") {
        const text = (node.content ?? []).map((c) => (c.type === "text" ? c.text : " ")).join("");
        return total + (text.trim() ? text.trim().split(/\s+/).length : 0);
      }
      if (node.type === "bulletList" || node.type === "orderedList") return total + words(node.content.flatMap((item) => item.content));
      if (node.type === "blockquote") return total + words(node.content);
      if (node.type === "table") return total + words(node.content.flatMap((row) => row.content.flatMap((cell) => cell.content)));
      return total;
    }, 0);
  return Math.max(1, Math.round(words(body.content) / 200));
}

function parsePost(row: { slug: string; content: unknown }): BlogPost | null {
  const parsed = blogPostSchema.safeParse({ ...(row.content as object), slug: row.slug });
  if (!parsed.success) {
    console.error(`[blog] "${row.slug}" fails the post check:`, parsed.error.issues[0]);
    return null;
  }
  return parsed.data;
}
