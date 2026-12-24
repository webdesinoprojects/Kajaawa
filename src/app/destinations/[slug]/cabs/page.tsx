import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { siteConfig } from "@/config/site";
import { getDestination, listLiveDestinationSlugs } from "@/features/destinations/server/destinations.service";
import { destinationSectionPath } from "@/content/destinations/slugs";
import { sharePhoto } from "@/features/media/server/photo-text";
import { subPageContent } from "@/features/destinations/sub-page";
import { DestinationCabsContent } from "@/features/destinations/pages/cabs-page";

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

export async function generateMetadata({ params }: PageProps<"/destinations/[slug]/cabs">): Promise<Metadata> {
  const destination = await getDestination((await params).slug);
  if (!destination) return {};
  const path = destinationSectionPath(destination.slug, "cabs");
  // Its own Google title, description and share photo (Cabs page tab), else the standard ones
  // and the main page's share photo (16 Dec 2026).
  const { title, description, image: share } = subPageContent(destination, "cabs").seo;
  return {
    title,
    description,
    alternates: { canonical: path },
    // Sample content until the admin dashboard publishes real fares.
    robots: { index: false, follow: true },
    openGraph: {
      type: "website",
      url: path,
      siteName: siteConfig.name,
      title,
      description,
      // The destination's own photo in link previews, as on its main page.
      ...(share && { images: [await sharePhoto(share.src, share.alt)] }),
      locale: "en_US",
    },
  };
}

/**
 * Cabs in <destination>: the destination's own cab page, inside its tabs. The site
 * header's "Cabs" still opens the general /cars/ page.
 */
export default async function DestinationCabsPage({ params }: PageProps<"/destinations/[slug]/cabs">) {
  const destination = await getDestination((await params).slug);
  if (!destination) notFound();
  return <DestinationCabsContent destination={destination} />;
}
