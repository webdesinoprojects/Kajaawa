import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { siteConfig } from "@/config/site";
import { cabPath } from "@/content/cabs/slugs";
import { CabPageView } from "@/features/cabs/components/cab-page-view";
import { getCabPage, listLiveCabSlugs } from "@/features/cabs/server/cab-pages.service";
import { sharePhoto } from "@/features/media/server/photo-text";

/**
 * The whole page is built from its address (`params`), and each address is prerendered
 * on its own. A click to it waits for that page instead of showing a loading skeleton
 * first; this tells Next's dev "instant navigation" check that this is intended.
 */
export const instant = false;

/**
 * The whole page is static, and an address that has no fresh copy (one published after
 * the build, or one whose data an admin save just expired) waits for its page to be
 * generated. Without this, Next serves the route's generic shell filled from data
 * captured at build time while it regenerates in the background, so the first visitor
 * after a save sees the old content (see plan.md, 7 Dec 2026, stale content).
 */
export const ensureStatic = "navigation";

/** Every published cab page is prerendered at build time; one published later renders on its first visit. */
export async function generateStaticParams() {
  return (await listLiveCabSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/cars/[slug]">): Promise<Metadata> {
  const page = await getCabPage((await params).slug);
  if (!page) return {};
  const canonical = cabPath(page.slug);
  const share = page.seo.ogImage ?? page.heroImage;
  return {
    title: page.seo.title,
    description: page.seo.description,
    alternates: { canonical },
    openGraph: {
      type: "article",
      url: canonical,
      siteName: siteConfig.name,
      title: page.seo.title,
      description: page.seo.description,
      ...(share && { images: [await sharePhoto(share)] }),
      locale: "en_US",
    },
  };
}

export default async function CabPageRoute({ params }: PageProps<"/cars/[slug]">) {
  const page = await getCabPage((await params).slug);
  if (!page) notFound();
  return <CabPageView page={page} slug={page.slug} destinations={page.destinations} locations={page.locations} />;
}
