import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BLOG_CATEGORIES_PATH, blogCategoryPath } from "@/content/blog/slugs";
import { blogTrail } from "@/features/breadcrumbs/breadcrumbs";
import { BlogListView } from "@/features/blog/components/blog-list-view";
import { blogCategoriesWithPosts } from "@/features/blog/server/blog-lists";

export const metadata: Metadata = {
  title: "Blog categories | Kajaawa",
  description: "Travel guides and itineraries for Northeast India, by topic.",
  alternates: { canonical: BLOG_CATEGORIES_PATH },
};

/** /blog/categories/: Home > Blog > Categories, and a link to each category with posts. */
export default async function BlogCategoriesRoute() {
  const categories = await blogCategoriesWithPosts();
  if (!categories.length) notFound();
  return (
    <BlogListView
      path={BLOG_CATEGORIES_PATH}
      trail={blogTrail()}
      crumb="Categories"
      title="Blog categories"
      links={{ label: "Blog categories", items: categories.map(({ category, posts }) => ({ label: category.name, href: blogCategoryPath(category.id), count: posts.length })) }}
    />
  );
}
