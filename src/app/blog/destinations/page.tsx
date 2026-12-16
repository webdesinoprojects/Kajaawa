import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BLOG_DESTINATIONS_PATH, blogDestinationPath } from "@/content/blog/slugs";
import { blogTrail } from "@/features/breadcrumbs/breadcrumbs";
import { BlogListView } from "@/features/blog/components/blog-list-view";
import { blogDestinationsWithPosts } from "@/features/blog/server/blog-lists";

export const metadata: Metadata = {
  title: "Blog by destination | Kajaawa",
  description: "Travel guides and itineraries for Northeast India, by destination.",
  alternates: { canonical: BLOG_DESTINATIONS_PATH },
};

/** /blog/destinations/: Home > Blog > Destinations, and a link to each destination with posts. */
export default async function BlogDestinationsRoute() {
  const destinations = await blogDestinationsWithPosts();
  if (!destinations.length) notFound();
  return (
    <BlogListView
      path={BLOG_DESTINATIONS_PATH}
      trail={blogTrail()}
      crumb="Destinations"
      title="Blog by destination"
      links={{
        label: "Destinations",
        items: destinations.map(({ destination, posts }) => ({ label: destination.name, href: blogDestinationPath(destination.slug), count: posts.length })),
      }}
    />
  );
}
