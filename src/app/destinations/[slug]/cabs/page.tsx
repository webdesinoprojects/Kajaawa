import { breadcrumbLd, destinationSectionTrail, SECTION_CRUMB_LABEL } from "@/features/breadcrumbs/breadcrumbs";
import type { Metadata } from "next";
import { destinationReviews } from "@/features/destinations/server/hub-reviews";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { siteConfig } from "@/config/site";

import { getDestination, getHubCabs, listLiveDestinationSlugs } from "@/features/destinations/server/destinations.service";
import { destinationSectionPath } from "@/content/destinations/slugs";
import { resolveSitePath } from "@/content/routes";
import { SiteBookingBox } from "@/features/cab-booking/components/site-booking-box";
import { CabsOverview } from "@/features/cab-booking/components/cabs-overview";
import { DestinationHero, HeroSummary } from "@/features/destinations/components/destination-hero";
import { DestinationTabs, tabCounts } from "@/features/destinations/components/destination-tabs";
import { FaqWithCallback, HubReviews, Nearby, WhyChoose } from "@/features/destinations/components/hub-sections";
import { hubStats } from "@/features/destinations/components/hub-stats";
import { CabCard } from "@/features/destinations/components/result-cards";
import { StickyTabs } from "@/features/destinations/components/sticky-tabs";
import { ThemedList } from "@/features/destinations/components/themed-list";
import { EnquiryDialog } from "@/features/enquiry/components/enquiry-dialog";
import { EnquirySection } from "@/features/enquiry/components/enquiry-section";
import { MoreExploreLinks } from "@/features/destinations/components/more-explore-links";
import { TagGroups } from "@/features/experiences/components/tag-groups";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { JsonLd } from "@/ui/json-ld";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";
import { sharePhoto } from "@/features/media/server/photo-text";
import { sharePhotoOf } from "@/features/destinations/sub-page";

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
  return (await listLiveDestinationSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/destinations/[slug]/cabs">): Promise<Metadata> {
  const destination = await getDestination((await params).slug);
  if (!destination) return {};
  // The main page's share photo (its Search engines box, else its first big photo).
  const share = sharePhotoOf(destination);
  const path = destinationSectionPath(destination.slug, "cabs");
  const title = `Cabs in ${destination.name}`;
  const description = `Book a cab in ${destination.name}: outstation routes, airport transfers, sightseeing and hourly rentals with local drivers.`;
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

  const { name, slug } = destination;
  const stats = hubStats(destination);
  const cabs = await getHubCabs(destination);
  const tagGroups = destination.tagGroups.map((g) => ({ title: g.title, links: g.links.map((l) => ({ label: l.label, href: resolveSitePath(l.href) })) }));

  return (
    <PhotoTextScope data={[destination, cabs]}>
    <SiteShell section="/destinations/" dockAction={null} enquiry={false}>
      <DestinationHero
        destination={destination}
        crumbs={destinationSectionTrail(destination)}
        stats={stats}
        toursHref="#book"
        cta="Book a cab"
        current={SECTION_CRUMB_LABEL.cabs}
        title={`Cabs in ${name}`}
        summary={false}
        tabs={
          <StickyTabs floating={<DestinationTabs slug={slug} current="cabs" counts={tabCounts(destination)} variant="float" />}>
            <DestinationTabs slug={slug} current="cabs" counts={tabCounts(destination)} variant="glass" />
          </StickyTabs>
        }
      />

      {/* The booking box (Outstation, Sightseeing, Airport, Hourly). */}
      <section id="book" aria-labelledby="book-title" className="wrap flex scroll-mt-28 flex-col gap-6 pt-12 md:scroll-mt-36 md:pt-14">
        <h2 id="book-title" className="font-display text-title font-bold tracking-[-0.03em]">
          Book a cab in {name}
        </h2>
        <Suspense fallback={<div className="h-48 rounded-2xl bg-cloud" />}>
          <SiteBookingBox />
        </Suspense>
      </section>

      {cabs.length ? (
        <section aria-labelledby="routes-cab-title" className="flex flex-col gap-8 pt-12 md:pt-16">
          <ThemedList
            rail
            heading={{ id: "routes-cab-title", title: `Cab routes in ${name}` }}
            label={`Cab routes in ${name}`}
            themes={destination.cabThemes}
            itemClassName="w-[60vw] max-w-[16rem] shrink-0 snap-start sm:w-[15.5rem]"
            items={cabs.map((c) => ({ key: c.slug, themes: c.themes, node: <CabCard cab={c} tall /> }))}
          />
        </section>
      ) : null}

      {/* Outstation routes, sightseeing packages, airport transfers, hourly rentals. */}
      <CabsOverview
        places={destination.places}
        afterPackages={
          <HeroSummary
            destination={destination}
            stats={stats}
            className="pt-12 md:pt-16"
            intro={[
              `Every cab in ${name} comes with a local driver who knows the hill roads: which falls are running, where the traffic builds up and where to stop for lunch.`,
              "Pick an outstation route, an airport transfer, a day of sightseeing or a cab by the hour. Fares are fixed and shown before you book, with tolls and the driver's allowance included.",
            ]}
          />
        }
      />

      <div className="pt-12 md:pt-16">
        <HubReviews name={name} rating={stats.rating} reviewCount={stats.reviews} reviews={await destinationReviews(destination, "all")} />
      </div>

      <FaqWithCallback title={`Questions about cabs in ${name}`} faqs={destination.faqs} callback={destination.callback} />

      <Nearby nearby={destination.nearby} title="Popular related destinations" />

      <WhyChoose why={destination.why} />

      {tagGroups.length ? (
        <div className="wrap py-12 md:py-14">
          <TagGroups groups={tagGroups} title={`More from ${name}`} />
        </div>
      ) : null}

      <MoreExploreLinks sections={destination.moreLinks} />

      <EnquiryDialog title="Talk to a local expert">
        <EnquirySection title="Talk to a local expert" inDialog />
      </EnquiryDialog>
      {/* The same trail as the visible one, for Google. */}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [breadcrumbLd(destinationSectionTrail(destination), { label: SECTION_CRUMB_LABEL.cabs, url: `${siteConfig.url}${destinationSectionPath(destination.slug, "cabs")}` })],
        }}
      />
    </SiteShell>
    </PhotoTextScope>
  );
}
