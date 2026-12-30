import { liveTitledGroups } from "@/features/links/server/live-links";
import { breadcrumbLd, destinationTrail } from "@/features/breadcrumbs/breadcrumbs";
import { destinationReviews } from "@/features/destinations/server/hub-reviews";
import Link from "next/link";
import { siteConfig } from "@/config/site";
import { getHubCabs } from "@/features/destinations/server/destinations.service";
import type { Destination } from "@/content/destinations/schema";
import { headingsFor } from "@/content/destinations/headings";
import { destinationPath, destinationSectionPath } from "@/content/destinations/slugs";
import { ExploreWays, type Way } from "@/features/destinations/components/explore-ways";
import { GoodToKnow, GuideHero, MustVisit, PlacesToVisit, ThingsToDo } from "@/features/destinations/components/guide-sections";
import { Handbook } from "@/features/destinations/components/handbook";
import { FaqWithCallback, HubReviews, Nearby, SectionHead, WhyChoose } from "@/features/destinations/components/hub-sections";
import { hubStats, RAIL_ITEM, RAIL_SIZES } from "@/features/destinations/components/hub-stats";
import { CabCard } from "@/features/destinations/components/result-cards";
import { ThemedList } from "@/features/destinations/components/themed-list";
import { TourCard } from "@/features/destinations/components/tour-card";
import { TravelInfo } from "@/features/destinations/components/travel-info";
import { EnquiryDialog } from "@/features/enquiry/components/enquiry-dialog";
import { EnquirySection } from "@/features/enquiry/components/enquiry-section";
import { MoreExploreLinks } from "@/features/destinations/components/more-explore-links";
import { TagGroups } from "@/features/experiences/components/tag-groups";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { JsonLd } from "@/ui/json-ld";
import { DestinationPostRows } from "@/features/blog/components/destination-post-rows";
import { Rail } from "@/ui/rail";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";
import { gapsOf } from "@/features/sections/components/added-sections";
import { DESTINATION_SLOTS } from "@/features/destinations/destination-slots";
import { pagePhotosLd } from "@/features/media/server/photo-ld";
import { getLabels } from "@/features/settings/server/settings.service";

/**
 * Everything on the destination's main page, /destinations/<slug>/. Used by the route and by the admin's live preview (24 Dec 2026), so the
 * preview always looks like the real page.
 */
export async function DestinationMainContent({ destination }: { destination: Destination }) {
  const { name, listings, attractions } = destination;
  const toursHref = destinationSectionPath(destination.slug, "tours");
  // Home > Destinations > Delhi (15 Dec 2026).
  const crumbs = destinationTrail();
  const reviews = await destinationReviews(destination, "all");
  const stats = hubStats(destination, reviews);
  // Section titles: the admin's own where written, else the standard ones.
  // A row not typed a title is named after its label (“New tours in Meghalaya”).
  const labels = await getLabels();
  const labelOf = (id: string) => labels.find((l) => l.id === id);
  const titles = headingsFor(name, destination.headings, {
    tours: labelOf(destination.sectionLabels.tours),
    attractions: labelOf(destination.sectionLabels.attractions),
    things: labelOf(destination.sectionLabels.things),
  });
  const cabs = await getHubCabs(destination);
  // The Things to do page's picks: experiences and short tours.
  const experiences = destination.outings;
  // The top rows show only the items carrying the label the destination chose for them (Admin → Labels).
  const topAttractions = attractions.filter((a) => a.labels.includes(destination.sectionLabels.attractions));
  const topThings = experiences.filter((o) => o.labels.includes(destination.sectionLabels.things));
  // Every tour and experience here with the "Top tours" label (14 Dec 2026).
  const popular = destination.popular;
  // Links to pages that aren't live are left out (17 Dec 2026).
  const tagGroups = await liveTitledGroups(destination.tagGroups);

  const ways: Way[] = [
    ...(listings.length ? [{ label: `${name} tours`, count: listings.length, unit: "packages, a day to a week", href: toursHref, image: destination.hero.images[0]! }] : []),
    ...(experiences.length ? [{ label: "Things to do", count: experiences.length, unit: "day experiences", href: destinationSectionPath(destination.slug, "experiences"), image: experiences[0]!.images[0]! }] : []),
    ...(attractions.length ? [{ label: "Attractions", count: attractions.length, unit: "places to see", href: destinationSectionPath(destination.slug, "attractions"), image: attractions[0]!.image }] : []),
    ...(cabs.length ? [{ label: "Cabs", count: cabs.length, unit: "routes with drivers", href: destinationSectionPath(destination.slug, "cabs"), image: cabs[0]!.image }] : []),
  ];

  const seeAll = (href: string, label: string) => (
    <Link href={href} className="inline-flex shrink-0 items-center font-display font-semibold whitespace-nowrap underline decoration-mandarin decoration-2 underline-offset-[6px]">
      {label}
    </Link>
  );

  // The sections staff added in each gap (30 Dec 2026).
  const gap = gapsOf(destination.added, DESTINATION_SLOTS.main, { className: "py-10 md:py-12" });

  return (
    <PhotoTextScope data={[destination, cabs]}>
    <SiteShell section="" enquiry={false}>
      <GuideHero destination={destination} crumbs={crumbs} />
      {gap("hero")}

      <MustVisit destination={destination} title={titles.mustVisit} />
      {gap("statement")}

      <ExploreWays name={name} ways={ways} title={titles.ways} />
      {gap("ways")}

      {popular.length ? (
        <section aria-labelledby="popular-title" className="flex flex-col gap-8 pt-14 md:pt-18">
          <Rail label={titles.tours} heading={{ id: "popular-title", title: titles.tours, action: destination.openSections.includes("tours") ? seeAll(toursHref, "See all") : undefined }}>
            {popular.map((l) => (
              <div key={l.id} className={RAIL_ITEM}>
                <TourCard listing={l} sizes={RAIL_SIZES} />
              </div>
            ))}
          </Rail>
        </section>
      ) : null}

      {gap("top-tours")}

      <PlacesToVisit name={name} slug={destination.slug} attractions={topAttractions} themes={[]} title={titles.attractions} action={seeAll(destinationSectionPath(destination.slug, "attractions"), "See all")} />

      {gap("places")}

      <ThingsToDo name={name} experiences={topThings} themes={[]} title={titles.things} action={seeAll(destinationSectionPath(destination.slug, "experiences"), "See all")} />

      {gap("things-row")}

      {/* One pale band: facts, then the practical information. */}
      <GoodToKnow name={name} facts={destination.facts} title={titles.facts} />
      {destination.info ? (
        <section aria-labelledby="info-title" className={`bg-cloud pb-12 md:pb-16 ${destination.facts.length ? "" : "pt-12 md:pt-16"}`}>
          <div className="flex flex-col gap-10">
            <SectionHead id="info-title" title={titles.info} />
            <div className="wrap">
              <TravelInfo name={name} info={destination.info} />
            </div>
          </div>
        </section>
      ) : null}

      {gap("info")}

      {/* Itineraries and travel guides from the blog (16 Dec 2026). */}
      <DestinationPostRows destination={destination} page="overview" className="pt-14 md:pt-18" />
      {gap("main-post-guides")}

      <Handbook name={name} guides={destination.guides} title={titles.guides} />
      {gap("guides")}

      {cabs.length ? (
        <section id="cabs" aria-labelledby="cabs-title" className="flex scroll-mt-28 flex-col gap-8 py-14 md:scroll-mt-36 md:py-18">
          <ThemedList
            rail
            heading={{ id: "cabs-title", title: titles.cabs, action: seeAll(destinationSectionPath(destination.slug, "cabs"), "See all") }}
            label={titles.cabs}
            themes={destination.cabThemes}
            itemClassName={RAIL_ITEM}
            items={cabs.map((c) => ({ key: c.slug, themes: c.themes, node: <CabCard cab={c} tall /> }))}
          />
        </section>
      ) : null}

      {gap("cabs-row")}

      <HubReviews name={name} rating={stats.rating} reviewCount={stats.reviews} reviews={reviews} title={titles.reviews} />
      {gap("reviews")}

      <FaqWithCallback title={titles.faqs} faqs={destination.faqs} callback={destination.callback} />
      {gap("faqs")}

      <Nearby nearby={destination.nearby} title={titles.nearby} destinationsOnly />
      {gap("nearby")}

      <WhyChoose why={destination.why} title={titles.why} />
      {gap("why")}

      {tagGroups.length ? (
        <div className="wrap py-12 md:py-14">
          <TagGroups groups={tagGroups} title={titles.links} />
        </div>
      ) : null}

      <MoreExploreLinks sections={destination.moreLinks} />
      {gap("links")}

      {/* "Talk to a local expert", "Get a callback" and "Send Enquiry" open the enquiry form as a popup. */}
      <EnquiryDialog title="Talk to a local expert">
        <EnquirySection title="Talk to a local expert" inDialog />
      </EnquiryDialog>

      <JsonLd data={await structuredData(destination)} />
    </SiteShell>
    </PhotoTextScope>
  );
}

/** Breadcrumb, FAQ, the destination and the page's photos. No rating markup while tours and reviews are sample content. */
async function structuredData(destination: Destination) {
  const url = `${siteConfig.url}${destinationPath(destination.slug)}`;
  const id = `${url}#destination`;
  const photos = await pagePhotosLd({ url, name: destination.seo.title, photos: [...destination.hero.images, ...destination.statementImages], about: id });
  return {
    "@context": "https://schema.org",
    "@graph": [
      breadcrumbLd(destinationTrail(), { label: destination.name, url }),
      ...(destination.faqs.length
        ? [
            {
              "@type": "FAQPage",
              url,
              mainEntity: destination.faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
            },
          ]
        : []),
      {
        "@type": "TouristDestination",
        "@id": id,
        name: destination.name,
        url,
        description: destination.seo.description,
        ...(photos && { image: photos.image.slice(0, 4).map((p) => ({ "@id": p["@id"] })) }),
      },
      ...(photos ? [photos] : []),
    ],
  };
}
