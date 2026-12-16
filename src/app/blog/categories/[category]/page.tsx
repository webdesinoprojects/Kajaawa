import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { blogCategoryPath } from "@/content/blog/slugs";
import { blogCategoriesTrail } from "@/features/breadcrumbs/breadcrumbs";
import { BlogListView } from "@/features/blog/components/blog-list-view";
import { blogCategoriesWithPosts, blogCategoryPage } from "@/features/blog/server/blog-lists";

/** Built from its address alone, prerendered per address (as the blog posts). */
export const instant = false;
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  const ids = (await blogCategoriesWithPosts()).map((c) => c.category.id);
  // Next needs at least one address to build the route; with none, one that is "not found".
  return (ids.length ? ids : ["no-posts-yet"]).map((category) => ({ category }));
}

export async function generateMetadata({ params }: PageProps<"/blog/categories/[category]">): Promise<Metadata> {
  const found = await blogCategoryPage((await params).category);
  if (!found) return {};
  return {
    title: `${found.category.name} | Kajaawa Blog`,
    description: `${found.category.name} for Northeast India from Kajaawa: ${found.posts.length} ${found.posts.length === 1 ? "post" : "posts"}.`,
    alternates: { canonical: blogCategoryPath(found.category.id) },
  };
}

/** /blog/categories/<category>/: Home > Blog > Categories > Travel Guides, and its posts. */
export default async function BlogCategoryRoute({ params }: PageProps<"/blog/categories/[category]">) {
  const found = await blogCategoryPage((await params).category);
  if (!found) notFound();
  return (
    <BlogListView
      path={blogCategoryPath(found.category.id)}
      trail={blogCategoriesTrail()}
      crumb={found.category.name}
      title={found.category.name}
      posts={found.posts}
    />
  );
}
