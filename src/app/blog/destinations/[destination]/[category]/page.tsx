import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { blogDestinationCategoryPath } from "@/content/blog/slugs";
import { blogDestinationsTrail } from "@/features/breadcrumbs/breadcrumbs";
import { BlogListView } from "@/features/blog/components/blog-list-view";
import { blogDestinationPage, blogDestinationsWithPosts } from "@/features/blog/server/blog-lists";

/** Built from its address alone, prerendered per address (as the blog posts). */
export const instant = false;
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  const pairs = (await blogDestinationsWithPosts()).flatMap(({ destination, posts }) =>
    [...new Set(posts.flatMap((p) => (p.category ? [p.category] : [])))].map((category) => ({ destination: destination.slug, category })),
  );
  // Next needs at least one address to build the route; with none, one that is "not found".
  return pairs.length ? pairs : [{ destination: "no-posts-yet", category: "no-posts-yet" }];
}

async function load(params: PageProps<"/blog/destinations/[destination]/[category]">["params"]) {
  const { destination, category } = await params;
  const found = await blogDestinationPage(destination, category);
  return found?.category ? { ...found, category: found.category } : null;
}

export async function generateMetadata({ params }: PageProps<"/blog/destinations/[destination]/[category]">): Promise<Metadata> {
  const found = await load(params);
  if (!found) return {};
  const { destination, category } = found;
  return {
    title: `${destination.name} ${category.name} | Kajaawa Blog`,
    description: `${category.name} for ${destination.name} from Kajaawa's local team.`,
    alternates: { canonical: blogDestinationCategoryPath(destination.slug, category.id) },
  };
}

/** /blog/destinations/<destination>/<category>/: Home > Blog > Destinations > Delhi > Travel Guides, and those posts. */
export default async function BlogDestinationCategoryRoute({ params }: PageProps<"/blog/destinations/[destination]/[category]">) {
  const found = await load(params);
  if (!found) notFound();
  const { destination, category } = found;
  return (
    <BlogListView
      path={blogDestinationCategoryPath(destination.slug, category.id)}
      trail={blogDestinationsTrail(destination)}
      crumb={category.name}
      title={`${destination.name} ${category.name.toLowerCase()}`}
      posts={found.posts}
    />
  );
}
