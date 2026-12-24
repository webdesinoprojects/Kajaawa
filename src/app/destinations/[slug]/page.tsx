import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { siteConfig } from "@/config/site";
import { getDestination, listLiveDestinationSlugs } from "@/features/destinations/server/destinations.service";
import { destinationPath } from "@/content/destinations/slugs";
import { sharePhoto } from "@/features/media/server/photo-text";
import { sharePhotoOf } from "@/features/destinations/sub-page";
import { DestinationMainContent } from "@/features/destinations/pages/main-page";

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

export async function generateStaticParams() {
  // Published destinations are built ahead; one published later renders on its first visit.
  const slugs = await listLiveDestinationSlugs();
  // Next needs at least one address to build the route; with none, one that is "not found"
  // (the page answers 404 for it, as the blog routes do; 22 Dec 2026).
  return (slugs.length ? slugs : ["none-yet"]).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/destinations/[slug]">): Promise<Metadata> {
  const destination = await getDestination((await params).slug);
  if (!destination) return {};
  // The share photo: the one chosen in Search engines, else the first big photo (15 Dec 2026).
  const share = sharePhotoOf(destination);
  const path = destinationPath(destination.slug);
  return {
    title: destination.seo.title,
    description: destination.seo.description,
    alternates: { canonical: path },
    // Sample content until the admin dashboard publishes real tours.
    robots: { index: false, follow: true },
    openGraph: {
      type: "website",
      url: path,
      siteName: siteConfig.name,
      title: destination.seo.title,
      description: destination.seo.description,
      ...(share && { images: [await sharePhoto(share.src, share.alt)] }),
      locale: "en_US",
    },
    twitter: { card: "summary_large_image" },
  };
}

/**
 * The destination page: everything about the place, with a way into each kind of
 * thing to book. Tours have their own page (/destinations/<slug>/tours/) and cabs
 * open the site's cab pages. Experiences and attractions are sections here until
 * their own detailed pages are ready.
 */
export default async function DestinationPage({ params }: PageProps<"/destinations/[slug]">) {
  const destination = await getDestination((await params).slug);
  if (!destination) notFound();
  return <DestinationMainContent destination={destination} />;
}
