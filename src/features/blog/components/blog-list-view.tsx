/**
 * One of the blog's list pages (categories, a category, destinations, a destination, a
 * destination's category): the blog's hero photo with the page's title and breadcrumb,
 * optional links to narrower pages, then the posts.
 */
import { siteConfig } from "@/config/site";
import { breadcrumbLd, type Crumb } from "@/features/breadcrumbs/breadcrumbs";
import { getBlogIndex, type BlogCard } from "@/features/blog/server/blog.service";
import { PageHero, PROSE, WIDE } from "@/features/pages/components/legacy-page-view";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { JsonLd } from "@/ui/json-ld";
import { BlogLinks, PostGrid } from "./post-grid";

export async function BlogListView({
  path,
  trail,
  crumb,
  title,
  intro,
  links,
  posts = [],
}: {
  path: string;
  trail: Crumb[];
  /** The page's own breadcrumb step: "Travel Guides". */
  crumb: string;
  /** The h1: "Delhi travel guides". */
  title: string;
  intro?: string;
  links?: { label: string; items: { label: string; href: string; count: number }[] };
  posts?: readonly BlogCard[];
}) {
  const index = await getBlogIndex();
  return (
    <PhotoTextScope data={[posts]}>
      <SiteShell section="/blog/">
        <PageHero title={title} crumb={crumb} trail={trail} heroImage={index?.hero?.src ?? null} bookingBox={false} />

        <div className="wrap flex flex-col gap-8 py-10 md:py-12">
          {intro ? <p className={`${PROSE} text-[1.05rem] leading-relaxed text-moss`}>{intro}</p> : null}
          {links?.items.length ? (
            <div className={WIDE}>
              <BlogLinks label={links.label} items={links.items} />
            </div>
          ) : null}
          {posts.length ? <PostGrid posts={posts} className={WIDE} /> : null}
        </div>

        <JsonLd data={{ "@context": "https://schema.org", "@graph": [breadcrumbLd(trail, { label: crumb, url: `${siteConfig.url}${path}` })] }} />
      </SiteShell>
    </PhotoTextScope>
  );
}
