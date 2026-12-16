import "server-only";
/**
 * What the blog's category and destination pages list (16 Dec 2026), from each post's
 * category and ticked destinations. Only categories and published destinations that
 * have at least one published post count: an empty list page is a 404, not a thin page.
 */
import { GUIDES_CATEGORY, ITINERARIES_CATEGORY, type BlogCategory } from "@/content/blog/categories";
import type { DestinationPostPage } from "@/content/blog/schema";
import { listLiveDestinations } from "@/features/destinations/server/destinations.service";
import { getBlogCategories } from "@/features/settings/server/settings.service";
import { listBlogCards, type BlogCard } from "./blog.service";

export type BlogDestination = { slug: string; name: string };

/** Every category with its posts (newest first), in the admin's order; empty ones left out. */
export async function blogCategoriesWithPosts(): Promise<{ category: BlogCategory; posts: BlogCard[] }[]> {
  const [categories, posts] = await Promise.all([getBlogCategories(), listBlogCards()]);
  return categories.map((category) => ({ category, posts: posts.filter((p) => p.category === category.id) })).filter((c) => c.posts.length);
}

/** Every published destination with its posts (newest first), A–Z; empty ones left out. */
export async function blogDestinationsWithPosts(): Promise<{ destination: BlogDestination; posts: BlogCard[] }[]> {
  const [destinations, posts] = await Promise.all([listLiveDestinations(), listBlogCards()]);
  return destinations
    .map((d) => ({ destination: { slug: d.slug, name: d.name }, posts: posts.filter((p) => p.destinations.includes(d.slug)) }))
    .filter((d) => d.posts.length);
}

/** One category's posts, or null (unknown category, or no posts). */
export async function blogCategoryPage(id: string) {
  return (await blogCategoriesWithPosts()).find((c) => c.category.id === id) ?? null;
}

/**
 * One destination's posts, and its categories that have posts there; with `categoryId`,
 * only that category's. Null for an unknown or draft destination, an unknown category, or
 * no posts.
 */
export async function blogDestinationPage(slug: string, categoryId?: string) {
  const found = (await blogDestinationsWithPosts()).find((d) => d.destination.slug === slug);
  if (!found) return null;
  const categories = (await getBlogCategories())
    .map((category) => ({ category, posts: found.posts.filter((p) => p.category === category.id) }))
    .filter((c) => c.posts.length);
  if (!categoryId) return { ...found, categories, category: null };
  const one = categories.find((c) => c.category.id === categoryId);
  return one ? { destination: found.destination, posts: one.posts, categories, category: one.category } : null;
}

/**
 * One destination page's itineraries and travel guides (16 Dec 2026): the published posts
 * in those two categories that tick this destination and this page, newest first.
 */
export async function destinationPostRows(slug: string, page: DestinationPostPage): Promise<{ itineraries: BlogCard[]; guides: BlogCard[] }> {
  const posts = (await listBlogCards()).filter((p) => p.destinations.includes(slug) && p.showOn.includes(page));
  return { itineraries: posts.filter((p) => p.category === ITINERARIES_CATEGORY), guides: posts.filter((p) => p.category === GUIDES_CATEGORY) };
}
