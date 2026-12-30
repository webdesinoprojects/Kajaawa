import { liveTitledGroups } from "@/features/links/server/live-links";
import { hasAttractionThemePage } from "@/content/destinations/schema";
import { breadcrumbLd, destinationSectionTrail, SECTION_CRUMB_LABEL } from "@/features/breadcrumbs/breadcrumbs";
import { destinationReviews } from "@/features/destinations/server/hub-reviews";
import Link from "next/link";
import { siteConfig } from "@/config/site";
import { pickedCards } from "@/features/destinations/server/destinations.service";
import { PlaceRowCard } from "@/features/destinations/components/place-row-card";
import type { Destination } from "@/content/destinations/schema";
import { destinationSectionPath } from "@/content/destinations/slugs";
import { DestinationHero } from "@/features/destinations/components/destination-hero";
import { DestinationTabs, tabCounts } from "@/features/destinations/components/destination-tabs";
import { FaqWithCallback, HubReviews, Nearby, WhyChoose } from "@/features/destinations/components/hub-sections";
import { Handbook } from "@/features/destinations/components/handbook";
import { attractionRowTitles, subPageContent } from "@/features/destinations/sub-page";
import { hubStats, RAIL_ITEM, RAIL_SIZES } from "@/features/destinations/components/hub-stats";
import { PlacesBrowser } from "@/features/destinations/components/places-browser";
import { StickyTabs } from "@/features/destinations/components/sticky-tabs";
import { TourCard } from "@/features/destinations/components/tour-card";
import { TravelInfo } from "@/features/destinations/components/travel-info";
import { CustomHtmlFrame } from "@/features/destinations/components/custom-html-frame";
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

/**
 * Everything on a destination's Attractions page, /destinations/<slug>/attractions/. Used by the route and by the admin's live preview (24 Dec 2026), so the
 * preview always looks like the real page.
 */
export async function DestinationAttractionsContent({ destination }: { destination: Destination }) {
  const { name, slug, attractions } = destination;
  // The Attractions page's own title, intro, reviews, info, FAQs…; each falls back to the main page's.
  const page = subPageContent(destination, "attractions");
  // Its row titles: typed on the Attractions page tab, else the standard ones (Phase 5).
  const rows = attractionRowTitles(name, destination.attractionsPage.rows);
  const toursHref = destinationSectionPath(slug, "tours");
  const experiencesHref = destinationSectionPath(slug, "experiences");
  const reviews = await destinationReviews(destination, "all");
  const stats = hubStats(destination, reviews);
  // The first number under the photos counts the places; the rating, days and price are
  // the destination's tours, as on its other pages (15 Dec 2026).
  // The three card rows are picked by search on the Attractions page tab (client decisions,
  // 21 Dec 2026): tours, experiences and attractions, in the picked order; an empty row is hidden.
  const picks = destination.attractionsPage.picks;
  const [topThings, popularTours, moreTours] = await Promise.all([pickedCards(picks.topThings ?? []), pickedCards(picks.popular ?? []), pickedCards(picks.moreTours ?? [])]);
  const topThingsTitle = rows.topThings;
  const popularTitle = rows.popular;
  // Links to pages that aren't live are left out (17 Dec 2026).
  const tagGroups = await liveTitledGroups(page.tagGroups);

  const seeAll = (href: string, label: string) => (
    <Link href={href} className="inline-flex shrink-0 items-center font-display font-semibold whitespace-nowrap underline decoration-mandarin decoration-2 underline-offset-[6px]">
      {label}
    </Link>
  );

  // The sections staff added in each gap (30 Dec 2026).
  const gap = gapsOf(destination.attractionsPage.added, DESTINATION_SLOTS.attractions, { className: "py-10 md:py-12" });

  return (
    <PhotoTextScope data={destination}>
    <SiteShell section="" enquiry={false}>
      <DestinationHero
        destination={destination}
        crumbs={destinationSectionTrail(destination)}
        stats={stats}
        first={{ value: String(attractions.length), label: attractions.length === 1 ? "place to visit" : "places to visit" }}
        toursHref="#places"
        cta="Browse all places"
        current={SECTION_CRUMB_LABEL.attractions}
        title={page.title}
        tagline={page.tagline}
        intro={page.intro}
        // Its own background photo (Attractions page tab), else the main page's photos and film.
        photo={destination.attractionsPage.photo}
        tabs={
          <StickyTabs floating={<DestinationTabs slug={slug} current="attractions" counts={tabCounts(destination)} open={destination.openSections} variant="float" />}>
            <DestinationTabs slug={slug} current="attractions" counts={tabCounts(destination)} open={destination.openSections} variant="glass" />
          </StickyTabs>
        }
      />
      {gap("ap-photo")}

      {topThings.length ? (
        <section className="pt-12 md:pt-14">
          <Rail label={topThingsTitle} heading={{ id: "top-exp-title", title: topThingsTitle, action: destination.openSections.includes("experiences") ? seeAll(experiencesHref, "See all") : undefined }}>
            {topThings.map((c) => (
              <div key={c.kind === "listing" ? c.listing.id : `attraction:${c.place.slug}`} className={RAIL_ITEM}>
                {c.kind === "listing" ? <TourCard listing={c.listing} sizes={RAIL_SIZES} /> : <PlaceRowCard place={c.place} sizes={RAIL_SIZES} />}
              </div>
            ))}
          </Rail>
        </section>
      ) : null}

      {gap("ap-things")}

      {popularTours.length ? (
        <section className="pt-12 md:pt-14">
          <Rail label={popularTitle} heading={{ id: "pop-title", title: popularTitle, action: destination.openSections.includes("tours") ? seeAll(toursHref, "See all") : undefined }}>
            {popularTours.map((c) => (
              <div key={c.kind === "listing" ? c.listing.id : `attraction:${c.place.slug}`} className={RAIL_ITEM}>
                {c.kind === "listing" ? <TourCard listing={c.listing} sizes={RAIL_SIZES} /> : <PlaceRowCard place={c.place} sizes={RAIL_SIZES} />}
              </div>
            ))}
          </Rail>
        </section>
      ) : null}

      {gap("ap-popular")}

      {/* Every place, with sticky theme filters. */}
      <section id="places" aria-labelledby="places-title" className="mt-12 scroll-mt-28 bg-cloud pt-12 pb-14 md:mt-16 md:scroll-mt-36 md:pt-16 md:pb-16">
        <div className="wrap pb-6">
          <h2 id="places-title" className="font-display text-title font-bold tracking-[-0.03em]">
            {rows.places}
          </h2>
        </div>
        <PlacesBrowser name={name} attractions={attractions} themes={destination.attractionThemes} destinationSlug={slug} themePages={destination.attractionThemes.filter((t) => hasAttractionThemePage(destination, t.id)).map((t) => t.id)} />
      </section>

      {gap("attractions")}

      {/* Itineraries and travel guides from the blog (16 Dec 2026). */}
      <DestinationPostRows destination={destination} page="attractions" />
      {gap("ap-post-guides")}

      <div className="pt-12 md:pt-16">
        <HubReviews name={name} rating={stats.rating} reviewCount={stats.reviews} reviews={reviews} title={page.titles.reviews} />
      </div>

      {gap("ap-reviews")}

      {/* The page's own HTML design, else the travel information tabs (16 Dec 2026). */}
      {page.infoHtml || page.info ? (
        <section aria-labelledby="info-title" className="bg-cloud py-12 md:py-16">
          <div className="wrap flex flex-col gap-10">
            <h2 id="info-title" className="font-display text-title font-bold tracking-[-0.03em]">
              {page.titles.info}
            </h2>
            {page.infoHtml ? <CustomHtmlFrame html={page.infoHtml} title={page.titles.info} /> : <TravelInfo name={name} info={page.info!} />}
          </div>
        </section>
      ) : null}

      {gap("ap-info")}

      {/* Same story box as the main page; its own cards, else the main page's. */}
      {page.guides.length ? (
        <div className="pt-12 md:pt-16">
          <Handbook name={name} guides={page.guides} title={page.titles.guides} />
        </div>
      ) : null}
      {gap("ap-guides")}

      {moreTours.length ? (
        <section className="pt-12 md:pt-16">
          <Rail label={rows.moreTours} heading={{ id: "more-title", title: rows.moreTours }}>
            {moreTours.map((c) => (
              <div key={c.kind === "listing" ? c.listing.id : `attraction:${c.place.slug}`} className={RAIL_ITEM}>
                {c.kind === "listing" ? <TourCard listing={c.listing} sizes={RAIL_SIZES} /> : <PlaceRowCard place={c.place} sizes={RAIL_SIZES} />}
              </div>
            ))}
          </Rail>
        </section>
      ) : null}

      {gap("ap-more-tours")}

      <FaqWithCallback title={page.titles.faqs} faqs={page.faqs} callback={page.callback} />
      {gap("ap-faqs")}

      {/* Same cards as the main page; a destination's card opens its Attractions page. */}
      <Nearby nearby={page.nearby} title={page.titles.nearby} />
      {gap("ap-nearby")}

      <WhyChoose why={page.why} title={page.titles.why} />
      {gap("ap-why")}

      {tagGroups.length ? (
        <div className="wrap py-12 md:py-14">
          <TagGroups groups={tagGroups} title={page.titles.links} />
        </div>
      ) : null}

      <MoreExploreLinks sections={page.moreLinks} />
      {gap("ap-links")}

      <EnquiryDialog title="Talk to a local expert">
        <EnquirySection title="Talk to a local expert" inDialog />
      </EnquiryDialog>

      <JsonLd data={structuredData(destination, page.faqs)} />
    </SiteShell>
    </PhotoTextScope>
  );
}

/** Breadcrumb, FAQ and the list of places. */
function structuredData(destination: Destination, faqs: Destination["faqs"]) {
  const url = `${siteConfig.url}${destinationSectionPath(destination.slug, "attractions")}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      breadcrumbLd(destinationSectionTrail(destination), { label: SECTION_CRUMB_LABEL.attractions, url }),
      ...(faqs.length
        ? [{ "@type": "FAQPage", url, mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })) }]
        : []),
      {
        "@type": "ItemList",
        url,
        itemListElement: destination.attractions.map((a, i) => ({ "@type": "ListItem", position: i + 1, item: { "@type": "TouristAttraction", name: a.name, description: a.text } })),
      },
    ],
  };
}
