import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { blogDestinationCategoryPath, blogDestinationPath } from "@/content/blog/slugs";
import { blogDestinationsTrail } from "@/features/breadcrumbs/breadcrumbs";
import { BlogListView } from "@/features/blog/components/blog-list-view";
import { blogDestinationPage, blogDestinationsWithPosts } from "@/features/blog/server/blog-lists";

/** Built from its address alone, prerendered per address (as the blog posts). */
export const instant = false;
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  const slugs = (await blogDestinationsWithPosts()).map((d) => d.destination.slug);
  // Next needs at least one address to build the route; with none, one that is "not found".
  return (slugs.length ? slugs : ["no-posts-yet"]).map((destination) => ({ destination }));
}

export async function generateMetadata({ params }: PageProps<"/blog/destinations/[destination]">): Promise<Metadata> {
  const found = await blogDestinationPage((await params).destination);
  if (!found) return {};
  const { name, slug } = found.destination;
  return {
    title: `${name} Travel Blog | Kajaawa`,
    description: `Travel guides and itineraries for ${name} from Kajaawa's local team.`,
    alternates: { canonical: blogDestinationPath(slug) },
  };
}

/** /blog/destinations/<destination>/: Home > Blog > Destinations > Delhi, its categories and its posts. */
export default async function BlogDestinationRoute({ params }: PageProps<"/blog/destinations/[destination]">) {
  const found = await blogDestinationPage((await params).destination);
  if (!found) notFound();
  const { destination } = found;
  return (
    <BlogListView
      path={blogDestinationPath(destination.slug)}
      trail={blogDestinationsTrail()}
      crumb={destination.name}
      title={`${destination.name} travel blog`}
      links={{
        label: `${destination.name} blog categories`,
        items: found.categories.map(({ category, posts }) => ({ label: category.name, href: blogDestinationCategoryPath(destination.slug, category.id), count: posts.length })),
      }}
      posts={found.posts}
    />
  );
}
