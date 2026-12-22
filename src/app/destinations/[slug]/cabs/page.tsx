import { liveTitledGroups } from "@/features/links/server/live-links";
import { breadcrumbLd, destinationSectionTrail, SECTION_CRUMB_LABEL } from "@/features/breadcrumbs/breadcrumbs";
import type { Metadata } from "next";
import { destinationCabReviews } from "@/features/destinations/server/hub-reviews";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { siteConfig } from "@/config/site";

import { getDestination, getHubCabs, listLiveDestinationSlugs } from "@/features/destinations/server/destinations.service";
import { destinationSectionPath } from "@/content/destinations/slugs";
import { SiteBookingBox } from "@/features/cab-booking/components/site-booking-box";
import { CabsOverview } from "@/features/cab-booking/components/cabs-overview";
import { DestinationHero } from "@/features/destinations/components/destination-hero";
import { DestinationTabs, tabCounts } from "@/features/destinations/components/destination-tabs";
import { FaqWithCallback, HubReviews, Nearby, SectionHead, WhyChoose } from "@/features/destinations/components/hub-sections";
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
import { cabRowTitles, subPageContent } from "@/features/destinations/sub-page";
import { ReadMore } from "@/features/experiences/components/read-more";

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

  const { name, slug } = destination;
  // Its hero shows no numbers (summary off), so no rating is needed here.
  const stats = hubStats(destination, []);
  const cabs = await getHubCabs(destination);
  // Its own texts from the Cabs page tab (16 Dec 2026); each empty one is the standard text
  // or the main page's, as on the other pages.
  const page = subPageContent(destination, "cabs");
  const rows = cabRowTitles(name, destination.cabsPage.rows);
  // Links to pages that aren't live are left out (17 Dec 2026).
  const tagGroups = await liveTitledGroups(page.tagGroups);

  return (
    <PhotoTextScope data={[destination, cabs]}>
    <SiteShell section="" dockAction={null} enquiry={false}>
      <DestinationHero
        destination={destination}
        crumbs={destinationSectionTrail(destination)}
        stats={stats}
        toursHref="#book"
        cta="Book a cab"
        current={SECTION_CRUMB_LABEL.cabs}
        title={page.title}
        tagline={page.tagline}
        // Its own background photo (Cabs page tab, 16 Dec 2026), else the main page's photos and film.
        photo={destination.cabsPage.photo}
        summary={false}
        tabs={
          <StickyTabs floating={<DestinationTabs slug={slug} current="cabs" counts={tabCounts(destination)} variant="float" />}>
            <DestinationTabs slug={slug} current="cabs" counts={tabCounts(destination)} variant="glass" />
          </StickyTabs>
        }
      />

      {/* Its own text under the photos, if typed; no numbers here (client request, 16 Dec 2026). */}
      {page.intro.length ? (
        <div className="wrap pt-12 md:pt-14">
          <ReadMore lines={5} className="flex max-w-[68ch] flex-col gap-4 text-[1.05rem] leading-relaxed text-ink/85">
            {page.intro.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </ReadMore>
        </div>
      ) : null}

      {/* The booking box (Outstation, Sightseeing, Airport, Hourly). */}
      <section id="book" aria-labelledby="book-title" className="wrap flex scroll-mt-28 flex-col gap-6 pt-12 md:scroll-mt-36 md:pt-14">
        <h2 id="book-title" className="font-display text-title font-bold tracking-[-0.03em]">
          {rows.book}
        </h2>
        <Suspense fallback={<div className="h-48 rounded-2xl bg-cloud" />}>
          <SiteBookingBox />
        </Suspense>
      </section>

      {cabs.length ? (
        <section aria-labelledby="routes-cab-title" className="flex flex-col gap-8 pt-12 md:pt-16">
          <SectionHead id="routes-cab-title" title={rows.cabs} />
          <ThemedList
            label={rows.cabs}
            themes={destination.cabThemes}
            pageSize={10}
            outerClassName="wrap flex flex-col gap-8"
            listClassName="grid gap-x-5 gap-y-8 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5"
            items={cabs.map((c) => ({ key: c.slug, themes: c.themes, node: <CabCard cab={c} /> }))}
          />
        </section>
      ) : null}

      {/* Outstation routes, sightseeing packages, airport transfers, hourly rentals. */}
      {/* No numbers block here (tours, rating, days, price): those are about tours, not cabs (client request, 16 Dec 2026). */}
      <CabsOverview destination={destination.slug} titles={{ outstation: rows.outstation, packages: rows.packages, transfers: rows.transfers, hourly: rows.hourly }} />

      <div className="pt-12 md:pt-16">
        {/* Only cab and taxi reviews; no tour score beside them (reviewCount 0 leaves the big number out), 17 Dec 2026. */}
        <HubReviews name={name} rating={0} reviewCount={0} reviews={await destinationCabReviews(destination)} title={page.titles.reviews} />
      </div>

      <FaqWithCallback title={page.titles.faqs} faqs={page.faqs} callback={page.callback} />

      <Nearby nearby={page.nearby} title={page.titles.nearby} />

      <WhyChoose why={page.why} title={page.titles.why} />

      {tagGroups.length ? (
        <div className="wrap py-12 md:py-14">
          <TagGroups groups={tagGroups} title={page.titles.links} />
        </div>
      ) : null}

      <MoreExploreLinks sections={page.moreLinks} />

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
