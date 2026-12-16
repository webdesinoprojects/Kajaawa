import { siteConfig } from "@/config/site";
import { blogPath } from "@/content/blog/slugs";
import type { BlogPost } from "@/content/blog/schema";
import { home } from "@/content/home";
import { resolveSitePath } from "@/content/routes";
import { PageHero } from "@/features/pages/components/legacy-page-view";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { TourCard } from "@/features/tours/components/tour-card";
import { listTourCards } from "@/features/tours/server/tours.service";
import { JsonLd } from "@/ui/json-ld";
import { blogPostTrail, breadcrumbLd, type Crumb } from "@/features/breadcrumbs/breadcrumbs";
import { Rail } from "@/ui/rail";
import { formatBlogDate } from "../format";
import { readingMinutes } from "../server/blog.service";
import { PostBody } from "./post-body";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";

/** Suggested tours shown when a post names none. */
const DEFAULT_TOURS = 6;

/** One blog post: cover, title, date and author, the article, then suggested tours. */
export async function BlogPostView({ post, notice }: { post: BlogPost; /** A line pinned over the page (the draft preview). */ notice?: string }) {
  // Home > Blog > Destinations > Delhi > Travel Guides, from its main destination and category (16 Dec 2026).
  const trail = await blogPostTrail(post);
  return (
    <PhotoTextScope data={post}>
    <SiteShell section="/blog/">
      {notice ? (
        <p role="status" className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-[0.85rem] font-medium whitespace-nowrap text-fog shadow-lg sm:bottom-6">
          {notice}
        </p>
      ) : null}
      <PageHero
        title={post.title}
        crumb={post.title}
        trail={trail}
        heroImage={post.cover?.src ?? null}
        bookingBox={false}
        note={`${formatBlogDate(post.publishedOn)} · ${post.author} · ${readingMinutes(post.body)} min read`}
      />

      <article className="wrap flex flex-col gap-6 py-10 md:py-12">
        <PostBody doc={post.body} />
      </article>

      <SuggestedTours slugs={post.tours} />
      {notice ? null : <JsonLd data={structuredData(post, trail)} />}
    </SiteShell>
    </PhotoTextScope>
  );
}

async function SuggestedTours({ slugs }: { slugs: string[] }) {
  const all = await listTourCards();
  const chosen = slugs.flatMap((slug) => all.find((t) => t.slug === slug) ?? []);
  const cards = chosen.length ? chosen : all.slice(0, DEFAULT_TOURS);
  if (!cards.length) return null;
  return (
    <PhotoTextScope data={all}>
    <div className="pb-10 md:pb-12">
      <Rail label="Suggested Tour Packages" heading={{ id: "suggested-tours", title: "Suggested Tour Packages" }}>
        {cards.map((card) => (
          <TourCard
            key={card.slug}
            layout="rail"
            sizes="(min-width: 640px) 272px, 62vw"
            tour={{
              title: card.title,
              href: resolveSitePath(card.href),
              image: card.image,
              ...(card.duration && { duration: card.duration }),
              ...(card.price && { price: card.price.amount, priceLabel: card.price.label, priceUnit: card.price.unit }),
              priceOnRequest: !card.price,
            }}
          />
        ))}
      </Rail>
    </div>
    </PhotoTextScope>
  );
}

function structuredData(post: BlogPost, trail: Crumb[]) {
  const url = `${siteConfig.url}${blogPath(post.slug)}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      breadcrumbLd(trail, { label: post.title, url }),
      {
        "@type": "BlogPosting",
        headline: post.title,
        description: post.summary,
        url,
        mainEntityOfPage: url,
        datePublished: post.publishedOn,
        author: { "@type": post.author.toLowerCase() === siteConfig.name.toLowerCase() ? "Organization" : "Person", name: post.author },
        publisher: { "@type": "Organization", name: siteConfig.name, logo: new URL(home.brand.logo, siteConfig.url).href },
        ...(post.cover && { image: new URL(post.cover.src, siteConfig.url).href }),
      },
    ],
  };
}
