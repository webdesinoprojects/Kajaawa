import { liveTitledGroups } from "@/features/links/server/live-links";
import { breadcrumbLd, destinationSectionTrail, SECTION_CRUMB_LABEL } from "@/features/breadcrumbs/breadcrumbs";
import type { Metadata } from "next";
import { destinationReviews } from "@/features/destinations/server/hub-reviews";
import Link from "next/link";
import { notFound } from "next/navigation";
import { siteConfig } from "@/config/site";
import { getDestination, listLiveDestinationSlugs } from "@/features/destinations/server/destinations.service";
import { hasThemePage, type Destination } from "@/content/destinations/schema";
import { destinationSectionPath } from "@/content/destinations/slugs";
import { DestinationHero } from "@/features/destinations/components/destination-hero";
import { DestinationTabs, tabCounts } from "@/features/destinations/components/destination-tabs";
import { StickyTabs } from "@/features/destinations/components/sticky-tabs";
import { HubBrowser } from "@/features/destinations/components/hub-browser";
import { Handbook } from "@/features/destinations/components/handbook";
import { FaqWithCallback, HubReviews, Nearby, SectionHead, WhyChoose } from "@/features/destinations/components/hub-sections";
import { hubStats, RAIL_ITEM, RAIL_SIZES } from "@/features/destinations/components/hub-stats";
import { TourCard } from "@/features/destinations/components/tour-card";
import { TravelInfo } from "@/features/destinations/components/travel-info";
import { CustomHtmlFrame } from "@/features/destinations/components/custom-html-frame";
import { PlacesToVisit } from "@/features/destinations/components/guide-sections";
import { popularToursStandard, toursAttractionsStandard, toursPageContent, toursPagePhoto, toursThingsStandard, TOP_ATTRACTIONS_MAX } from "@/features/destinations/sub-page";
import { getLabels } from "@/features/settings/server/settings.service";
import { EnquiryDialog } from "@/features/enquiry/components/enquiry-dialog";
import { EnquirySection } from "@/features/enquiry/components/enquiry-section";
import { MoreExploreLinks } from "@/features/destinations/components/more-explore-links";
import { TagGroups } from "@/features/experiences/components/tag-groups";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { JsonLd } from "@/ui/json-ld";
import { DestinationPostRows } from "@/features/blog/components/destination-post-rows";
import { Rail } from "@/ui/rail";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";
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

export async function generateStaticParams() {
  // Published destinations are built ahead; one published later renders on its first visit.
  const slugs = await listLiveDestinationSlugs();
  // Next needs at least one address to build the route; with none, one that is "not found"
  // (the page answers 404 for it, as the blog routes do; 22 Dec 2026).
  return (slugs.length ? slugs : ["none-yet"]).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/destinations/[slug]/tours">): Promise<Metadata> {
  const destination = await getDestination((await params).slug);
  if (!destination) return {};
  const path = destinationSectionPath(destination.slug, "tours");
  // Its own title and description, else the standard title and the main page's description.
  const { title, description, image } = toursPageContent(destination).seo;
  return {
    title,
    description,
    alternates: { canonical: path },
    // Sample content until the admin dashboard publishes real tours.
    robots: { index: false, follow: true },
    openGraph: {
      type: "website",
      url: path,
      siteName: siteConfig.name,
      title,
      description,
      // Its own share photo (Search engines box), else the main page's (15 Dec 2026).
      ...(image && { images: [await sharePhoto(image.src, image.alt)] }),
      locale: "en_US",
    },
    twitter: { card: "summary_large_image" },
  };
}

/**
 * A destination's tour page (the hub the client approved), now one level under
 * the destination page. Content and layout are as approved; the list's filter is
 * tours-only with a desktop sidebar.
 */
export default async function DestinationToursPage({ params }: PageProps<"/destinations/[slug]/tours">) {
  const destination = await getDestination((await params).slug);
  if (!destination) notFound();

  const { name, listings } = destination;
  // The Tours page's own title, intro, reviews, info, FAQs…; each falls back to the main page's.
  const page = toursPageContent(destination);
  // Home > Destinations > Delhi > Tours (15 Dec 2026).
  const crumbs = destinationSectionTrail(destination);
  // The row under the photo: every tour and experience here with this row's own label,
  // chosen on the Tours page tab (Popular unless changed), apart from the main page's Top
  // tours. Its title: the one typed there, else named after that label (15 Dec 2026).
  const popular = destination.toursPopular;
  const labels = await getLabels();
  const labelOf = (id: string) => labels.find((l) => l.id === id);
  const popularTitle = destination.toursPage.popularTitle || popularToursStandard(name, labelOf(destination.sectionLabels.toursPopular));
  const reviews = await destinationReviews(destination, "tours");
  const stats = hubStats(destination, reviews);
  // "Top … experiences": the things to do carrying this page's own label for that row (Top
  // rated unless changed; apart from the Things to do page's, 15 Dec 2026), in that page's
  // order. Its title: the one typed on the Tours page tab, else named after the label.
  const experiences = destination.outings.filter((l) => l.labels.includes(destination.sectionLabels.toursThings));
  const experiencesTitle = destination.toursPage.thingsTitle || toursThingsStandard(name, labelOf(destination.sectionLabels.toursThings));
  // "Top attractions in …": the attractions that tick this page ("Show on", 16 Dec 2026) with
  // this page's own label (Popular unless changed), titled the same way.
  const topAttractions = destination.attractions
    .filter((a) => a.pages.includes("tours") && a.labels.includes(destination.sectionLabels.toursAttractions))
    .slice(0, TOP_ATTRACTIONS_MAX);
  const attractionsTitle = destination.toursPage.attractionsTitle || toursAttractionsStandard(name, labelOf(destination.sectionLabels.toursAttractions));
  // Multi-day tours, shortest first, drawn as their route.
  const seeAll = (href: string, label: string) => (
    <Link href={href} className="inline-flex shrink-0 items-center font-display font-semibold whitespace-nowrap underline decoration-mandarin decoration-2 underline-offset-[6px]">
      {label}
    </Link>
  );
  // The tours on this page carrying the label chosen for the row (Recommended unless changed),
  // in the page's order. None = no row (decided 14 Dec 2026).
  const recommended = listings.filter((l) => l.labels.includes(destination.sectionLabels.recommended));
  // Links to pages that aren't live are left out (17 Dec 2026).
  const tagGroups = await liveTitledGroups(page.tagGroups);

  return (
    <PhotoTextScope data={destination}>
    <SiteShell section="" enquiry={false}>
      <DestinationHero
        destination={destination}
        crumbs={crumbs}
        stats={stats}
        toursHref="#tours"
        current={SECTION_CRUMB_LABEL.tours}
        title={page.title}
        tagline={page.tagline}
        intro={page.intro}
        photo={toursPagePhoto(destination)}
        tabs={
          // Same glass bar as the destination page; its sticky copy stays under the header.
          <StickyTabs floating={<DestinationTabs slug={destination.slug} current="tours" counts={tabCounts(destination)} variant="float" />}>
            <DestinationTabs slug={destination.slug} current="tours" counts={tabCounts(destination)} variant="glass" />
          </StickyTabs>
        }
      />

      {popular.length ? (
        <section aria-labelledby="popular-title" className="flex flex-col gap-10 pt-12 pb-12 md:pt-14 md:pb-16">
          <Rail label={popularTitle} heading={{ id: "popular-title", title: popularTitle }}>
            {popular.map((l) => (
              <div key={l.id} className={RAIL_ITEM}>
                <TourCard listing={l} sizes={RAIL_SIZES} />
              </div>
            ))}
          </Rail>
        </section>
      ) : null}

      <section id="tours" aria-labelledby="tours-title" className="scroll-mt-28 bg-cloud pt-12 pb-14 md:scroll-mt-36 md:pt-16 md:pb-18">
        <div className="wrap pb-8">
          <h2 id="tours-title" className="font-display text-title font-bold tracking-[-0.03em]">
            {name} tour packages
          </h2>
        </div>
        <HubBrowser name={name} slug={destination.slug} categories={destination.categories} listings={listings} interlude={destination.interlude} themePages={destination.categories.filter((c) => hasThemePage(destination, c.id)).map((c) => c.id)} />
      </section>


      {experiences.length ? (
        <section id="experiences" aria-labelledby="experiences-title" className="flex scroll-mt-28 md:scroll-mt-36 flex-col gap-10 pt-14 pb-12 md:pt-18 md:pb-16">
          <Rail label={experiencesTitle} heading={{ id: "experiences-title", title: experiencesTitle, action: seeAll(destinationSectionPath(destination.slug, "experiences"), "See all") }}>
            {experiences.map((l) => (
              <div key={l.id} className={RAIL_ITEM}>
                <TourCard listing={l} sizes={RAIL_SIZES} />
              </div>
            ))}
          </Rail>
        </section>
      ) : null}

      {/* Same row as the main page's Places to visit: the attractions with the label chosen for this row on the Tours page tab (Popular unless changed). */}
      <PlacesToVisit name={name} slug={destination.slug} attractions={topAttractions} themes={[]} title={attractionsTitle} spacing="pt-0 pb-16 md:pb-20" action={seeAll(destinationSectionPath(destination.slug, "attractions"), "See all")} />

      <HubReviews name={name} rating={stats.rating} reviewCount={stats.reviews} reviews={reviews} title={page.titles.reviews} />

      {/* The page's own HTML design, else the travel information tabs (16 Dec 2026). */}
      {page.infoHtml || page.info ? (
        <section aria-labelledby="info-title" className="bg-cloud py-12 md:py-16">
          <div className="flex flex-col gap-10">
            <SectionHead id="info-title" title={page.titles.info} />
            <div className="wrap">
              {page.infoHtml ? <CustomHtmlFrame html={page.infoHtml} title={page.titles.info} /> : <TravelInfo name={name} info={page.info!} />}
            </div>
          </div>
        </section>
      ) : null}

      {/* Itineraries and travel guides from the blog (16 Dec 2026). */}
      <DestinationPostRows destination={destination} page="tours" />

      {/* Same story box as the main page; its own cards, else the main page's. */}
      {page.guides.length ? (
        <div className="pb-12 md:pb-16">
          <Handbook name={name} guides={page.guides} title={page.titles.guides} />
        </div>
      ) : null}

      {recommended.length ? (
        <section aria-labelledby="recommended-title" className="flex flex-col gap-10 pb-12 md:pb-16">
          <Rail label={`Recommended ${name} tours`} heading={{ id: "recommended-title", title: `Recommended ${name} tours` }}>
            {recommended.map((l) => (
              <div key={l.id} className={RAIL_ITEM}>
                <TourCard listing={l} sizes={RAIL_SIZES} />
              </div>
            ))}
          </Rail>
        </section>
      ) : null}

      <FaqWithCallback title={page.titles.faqs} faqs={page.faqs} callback={page.callback} />

      {/* Same cards as the main page; a destination's card opens its Tours page. */}
      <Nearby nearby={page.nearby} title={page.titles.nearby} />

      <WhyChoose why={page.why} title={page.titles.why} />

      {tagGroups.length ? (
        <div className="wrap py-12 md:py-14">
          <TagGroups groups={tagGroups} title={page.titles.links} />
        </div>
      ) : null}

      <MoreExploreLinks sections={page.moreLinks} />

      {/* "Talk to a local expert", "Get a callback" and "Send Enquiry" open the enquiry form as a popup. */}
      <EnquiryDialog title="Talk to a local expert">
        <EnquirySection title="Talk to a local expert" inDialog />
      </EnquiryDialog>

      <JsonLd data={structuredData(destination, page.faqs)} />
    </SiteShell>
    </PhotoTextScope>
  );
}

/** Breadcrumb, FAQ and the tour list. No rating markup while tours and reviews are sample content. */
function structuredData(destination: Destination, faqs: Destination["faqs"]) {
  const url = `${siteConfig.url}${destinationSectionPath(destination.slug, "tours")}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      breadcrumbLd(destinationSectionTrail(destination), { label: SECTION_CRUMB_LABEL.tours, url }),
      ...(faqs.length
        ? [
            {
              "@type": "FAQPage",
              url,
              mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
            },
          ]
        : []),
      {
        "@type": "ItemList",
        url,
        itemListElement: destination.listings.map((l, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: l.title,
          url: `${siteConfig.url}${l.href}`,
        })),
      },
    ],
  };
}
