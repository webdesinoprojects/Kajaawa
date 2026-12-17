import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { siteConfig } from "@/config/site";
import { blogPath } from "@/content/blog/slugs";
import { BlogPostView } from "@/features/blog/components/post-view";
import { getBlogPost, listLiveBlogSlugs } from "@/features/blog/server/blog.service";
import { sharePhoto } from "@/features/media/server/photo-text";

/**
 * The whole page is built from its address (`params`), and each address is prerendered
 * on its own. A click to it waits for that page instead of showing a loading skeleton
 * first; this tells Next's dev "instant navigation" check that this is intended.
 */
export const instant = false;

/** An address with no fresh copy waits for its page to be generated (as the tour pages). */
export const ensureStatic = "navigation";

/** Every published post is prerendered at build time; one published later renders on its first visit. */
export async function generateStaticParams() {
  const slugs = await listLiveBlogSlugs();
  // Next needs at least one address to build the route. With no posts, one that is "not found".
  return (slugs.length ? slugs : ["no-posts-yet"]).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/blog/[slug]">): Promise<Metadata> {
  const post = await getBlogPost((await params).slug);
  if (!post) return {};
  const url = blogPath(post.slug);
  // Left empty in the admin: the post's own title and summary.
  const title = post.seo.title || `${post.title} | ${siteConfig.name}`;
  const description = post.seo.description || post.summary;
  const share = post.seo.image ?? post.cover;
  return {
    title,
    description,
    alternates: { canonical: url, types: { "application/rss+xml": "/feed/" } },
    openGraph: {
      type: "article",
      url,
      siteName: siteConfig.name,
      title,
      description,
      publishedTime: post.publishedOn,
      authors: [post.author],
      ...(share && { images: [await sharePhoto(share.src, share.alt)] }),
      locale: "en_US",
    },
  };
}

/** /blog/<slug>/: a published post. Unknown and draft slugs 404 in src/proxy.ts. */
export default async function BlogPostRoute({ params }: PageProps<"/blog/[slug]">) {
  const post = await getBlogPost((await params).slug);
  if (!post) notFound();
  return <BlogPostView post={post} />;
}
