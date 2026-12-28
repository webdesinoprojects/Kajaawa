import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { siteConfig } from "@/config/site";
import { BLOG_CATEGORIES_PATH, BLOG_DESTINATIONS_PATH, blogCategoryPath, blogDestinationPath } from "@/content/blog/slugs";
import { PostBody } from "@/features/blog/components/post-body";
import { blogCategoriesWithPosts, blogDestinationsWithPosts } from "@/features/blog/server/blog-lists";
import { getBlogIndex, listBlogCards } from "@/features/blog/server/blog.service";
import { PageHero, PROSE, WIDE } from "@/features/pages/components/legacy-page-view";
import { breadcrumbLd, HOME_CRUMB } from "@/features/breadcrumbs/breadcrumbs";
import { BlogBrowse, PostGrid } from "@/features/blog/components/post-grid";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { JsonLd } from "@/ui/json-ld";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";
import { sharePhoto } from "@/features/media/server/photo-text";

export async function generateMetadata(): Promise<Metadata> {
  const index = await getBlogIndex();
  if (!index) return {};
  return {
    title: index.seo.title,
    description: index.seo.description,
    alternates: { canonical: "/blog/", types: { "application/rss+xml": "/feed/" } },
    openGraph: {
      type: "website",
      url: "/blog/",
      siteName: siteConfig.name,
      title: index.seo.title,
      description: index.seo.description,
      ...(index.hero && { images: [await sharePhoto(index.hero.src, index.hero.alt)] }),
      locale: "en_US",
    },
  };
}

/** /blog/: links to the categories and destinations that have posts (28 Dec 2026), the intro, then every published post, newest first. */
export default async function BlogRoute() {
  const [index, posts, categories, destinations] = await Promise.all([getBlogIndex(), listBlogCards(), blogCategoriesWithPosts(), blogDestinationsWithPosts()]);
  if (!index) notFound();

  return (
    <PhotoTextScope data={[index, posts]}>
    <SiteShell section="/blog/">
      <PageHero title={index.title} crumb="Blog" heroImage={index.hero?.src ?? null} bookingBox={false} />

      <div className="wrap pt-4 empty:hidden md:pt-5">
        <BlogBrowse
          groups={[
            {
              title: "Categories",
              allHref: BLOG_CATEGORIES_PATH,
              items: categories.map((c) => ({ label: c.category.name, href: blogCategoryPath(c.category.id), count: c.posts.length })),
            },
            {
              title: "Destinations",
              allHref: BLOG_DESTINATIONS_PATH,
              items: destinations.map((d) => ({ label: d.destination.name, href: blogDestinationPath(d.destination.slug), count: d.posts.length })),
            },
          ]}
        />
      </div>

      <div className="wrap flex flex-col gap-6 py-10 md:py-12">
        <PostBody doc={index.intro} />

        {posts.length ? (
          <PostGrid posts={posts} className={WIDE} />
        ) : (
          <p className={`${PROSE} text-moss`}>No posts yet.</p>
        )}

        <PostBody doc={index.outro} />
      </div>

      {/* Home > Blog (client's list, 16 Dec 2026). */}
      <JsonLd data={{ "@context": "https://schema.org", "@graph": [breadcrumbLd([HOME_CRUMB], { label: "Blog", url: `${siteConfig.url}/blog/` })] }} />
    </SiteShell>
    </PhotoTextScope>
  );
}
