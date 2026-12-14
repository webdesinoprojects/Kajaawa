import type { Metadata } from "next";
import { BlurImage as Image } from "@/ui/blur-image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { siteConfig } from "@/config/site";
import { blogPath } from "@/content/blog/slugs";
import { PostBody } from "@/features/blog/components/post-body";
import { formatBlogDate } from "@/features/blog/format";
import { getBlogIndex, listBlogCards } from "@/features/blog/server/blog.service";
import { PageHero, pageStructuredData, PROSE, WIDE } from "@/features/pages/components/legacy-page-view";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { RippleTile } from "@/features/tours/components/tour-card";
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

/** /blog/: the intro, then every published post, newest first. */
export default async function BlogRoute() {
  const [index, posts] = await Promise.all([getBlogIndex(), listBlogCards()]);
  if (!index) notFound();

  return (
    <PhotoTextScope data={[index, posts]}>
    <SiteShell section="/blog/">
      <PageHero title={index.title} crumb={index.title} heroImage={index.hero?.src ?? null} bookingBox={false} />

      <div className="wrap flex flex-col gap-6 py-10 md:py-12">
        <PostBody doc={index.intro} />

        {posts.length ? (
          <ul className={`${WIDE} grid gap-x-5 gap-y-10 py-6 sm:grid-cols-2 lg:grid-cols-3`}>
            {posts.map((post) => (
              <li key={post.slug} className="group relative flex flex-col gap-3">
                <div className="relative aspect-[16/10] overflow-clip rounded-xl bg-river">
                  {post.cover ? (
                    <Image
                      src={post.cover.src}
                      alt=""
                      fill
                      sizes="(min-width: 1024px) 380px, (min-width: 640px) 45vw, 92vw"
                      className="object-cover transition-transform duration-700 ease-out-expo group-hover:scale-[1.02]"
                    />
                  ) : (
                    <RippleTile />
                  )}
                </div>
                <p className="label text-moss">
                  {formatBlogDate(post.publishedOn)} · {post.minutes} min read
                </p>
                <h2 className="line-clamp-2 font-display sm:min-h-[2lh] text-[1.3rem] leading-snug font-semibold tracking-[-0.01em]">
                  <Link href={blogPath(post.slug)} className="after:absolute after:inset-0">
                    {post.title}
                  </Link>
                </h2>
                <p className="line-clamp-3 text-[0.95rem] leading-relaxed text-moss">{post.summary}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className={`${PROSE} text-moss`}>No posts yet.</p>
        )}

        <PostBody doc={index.outro} />
      </div>

      <JsonLd data={await pageStructuredData({ path: "/blog/", title: index.title, fallbackTitle: index.seo.title, faqs: [] })} />
    </SiteShell>
    </PhotoTextScope>
  );
}
