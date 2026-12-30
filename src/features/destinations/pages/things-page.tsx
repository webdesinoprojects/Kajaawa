import { liveTitledGroups } from "@/features/links/server/live-links";
import { breadcrumbLd, destinationSectionTrail, SECTION_CRUMB_LABEL } from "@/features/breadcrumbs/breadcrumbs";
import { destinationReviews } from "@/features/destinations/server/hub-reviews";
import Link from "next/link";
import { siteConfig } from "@/config/site";
import { hasExperienceThemePage, type Destination } from "@/content/destinations/schema";
import { destinationSectionPath } from "@/content/destinations/slugs";
import { DestinationHero } from "@/features/destinations/components/destination-hero";
import { DestinationTabs, tabCounts } from "@/features/destinations/components/destination-tabs";
import { FaqWithCallback, HubReviews, Nearby, WhyChoose } from "@/features/destinations/components/hub-sections";
import { Handbook } from "@/features/destinations/components/handbook";
import { subPageContent, toursAttractionsStandard, TOP_ATTRACTIONS_MAX } from "@/features/destinations/sub-page";
import { PlacesToVisit } from "@/features/destinations/components/guide-sections";
import { getLabels } from "@/features/settings/server/settings.service";
import { hubStats, RAIL_ITEM, RAIL_SIZES } from "@/features/destinations/components/hub-stats";
import { StickyTabs } from "@/features/destinations/components/sticky-tabs";
import { ThingsBrowser } from "@/features/destinations/components/things-browser";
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
 * Everything on a destination's Things to do page, /destinations/<slug>/experiences/. Used by the route and by the admin's live preview (24 Dec 2026), so the
 * preview always looks like the real page.
 */
export async function DestinationThingsContent({ destination }: { destination: Destination }) {
  const { name, slug } = destination;
  // The Things to do page's own title, intro, reviews, info, FAQs…; each falls back to the main page's.
  const page = subPageContent(destination, "things");
  const toursHref = destinationSectionPath(slug, "tours");
  // The reviews band keeps the destination's number (tours and experiences); the numbers
  // under the photos describe this page's things to do (14 Dec 2026).
  const reviews = await destinationReviews(destination, "things");
  const thingStats = hubStats(destination, reviews, "things");
  // The picked things to do (experiences and short tours), in the admin's order.
  const things = destination.outings;
  // The two rows: the things to do carrying the label chosen for each (Top rated and
  // Recommended unless changed), in this page's order. A row with none is hidden (14 Dec 2026).
  const top = things.filter((l) => l.labels.includes(destination.sectionLabels.topThings));
  const recommended = things.filter((l) => l.labels.includes(destination.sectionLabels.recommendedThings));
  // Every tour and experience here with the "Top tours" label (14 Dec 2026).
  const popularTours = destination.popular;
  const attractionLabel = (await getLabels()).find((l) => l.id === destination.sectionLabels.thingsAttractions);
  // Only the attractions that tick this page ("Show on", 16 Dec 2026), with the row's label.
  const topAttractions = destination.attractions
    .filter((a) => a.pages.includes("things") && a.labels.includes(destination.sectionLabels.thingsAttractions))
    .slice(0, TOP_ATTRACTIONS_MAX);
  // Links to pages that aren't live are left out (17 Dec 2026).
  const tagGroups = await liveTitledGroups(page.tagGroups);

  const seeAll = (href: string, label: string) => (
    <Link href={href} className="inline-flex shrink-0 items-center font-display font-semibold whitespace-nowrap underline decoration-mandarin decoration-2 underline-offset-[6px]">
      {label}
    </Link>
  );

  // The dark box between the cards, unless it is left empty.
  const box = destination.thingsPage.interlude;
  // The sections staff added in each gap (30 Dec 2026).
  const gap = gapsOf(destination.thingsPage.added, DESTINATION_SLOTS.things, { className: "py-10 md:py-12" });

  return (
    <PhotoTextScope data={destination}>
    <SiteShell section="" enquiry={false}>
      {/* Breadcrumb, title, full-width cover, the destination's tabs. */}
      <DestinationHero
        destination={destination}
        crumbs={destinationSectionTrail(destination)}
        stats={thingStats}
        toursHref="#all"
        cta="Browse all things to do"
        current={SECTION_CRUMB_LABEL.experiences}
        title={page.title}
        tagline={page.tagline}
        intro={page.intro}
        // Its own background photo (Things to do page tab), else the main page's photos and film.
        photo={destination.thingsPage.photo}
        tabs={
          <StickyTabs floating={<DestinationTabs slug={slug} current="experiences" counts={tabCounts(destination)} open={destination.openSections} variant="float" />}>
            <DestinationTabs slug={slug} current="experiences" counts={tabCounts(destination)} open={destination.openSections} variant="glass" />
          </StickyTabs>
        }
      />
      {gap("th-photo")}

      {top.length ? (
        <section className="pt-12 md:pt-14">
          <Rail label={`Top ${name} experiences`} heading={{ id: "top-exp-title", title: `Top ${name} experiences` }}>
            {top.map((l) => (
              <div key={l.id} className={RAIL_ITEM}>
                <TourCard listing={l} sizes={RAIL_SIZES} />
              </div>
            ))}
          </Rail>
        </section>
      ) : null}

      {gap("things-top")}

      {/* Every thing to do, with sticky theme filters. */}
      <section id="all" aria-labelledby="all-title" className="scroll-mt-28 bg-cloud pt-12 pb-14 md:scroll-mt-36 md:pt-16 md:pb-16">
        <div className="wrap pb-6">
          <h2 id="all-title" className="font-display text-title font-bold tracking-[-0.03em]">
            Top things to do in {name}
          </h2>
        </div>
        <ThingsBrowser name={name} slug={slug} experiences={things} themes={destination.experienceThemes} themePages={destination.experienceThemes.filter((t) => hasExperienceThemePage(destination, t.id)).map((t) => t.id)} interlude={box && (box.title || box.text) ? box : null} />
      </section>

      {gap("th-interlude")}

      {popularTours.length ? (
        <section className="pt-12 md:pt-16">
          <Rail label={`Popular ${name} tours`} heading={{ id: "pop-title", title: `Popular ${name} tours`, action: destination.openSections.includes("tours") ? seeAll(toursHref, "See all") : undefined }}>
            {popularTours.map((l) => (
              <div key={l.id} className={RAIL_ITEM}>
                <TourCard listing={l} sizes={RAIL_SIZES} />
              </div>
            ))}
          </Rail>
        </section>
      ) : null}

      {gap("th-popular")}

      {/* The attractions with the label chosen for this row on the Things to do page tab (Popular unless changed). */}
      {/* Same row as the main page's Places to visit: this page's own label (Popular unless changed), at most 20, its own or label-named title. */}
      <PlacesToVisit
        name={name}
        slug={destination.slug}
        attractions={topAttractions}
        themes={[]}
        title={destination.thingsPage.attractionsTitle || toursAttractionsStandard(name, attractionLabel)}
        spacing="pt-12 pb-16 md:pt-16 md:pb-20"
        action={seeAll(destinationSectionPath(slug, "attractions"), "See all")}
      />

      {gap("th-attractions")}

      <HubReviews name={name} rating={thingStats.rating} reviewCount={thingStats.reviews} reviews={reviews} title={page.titles.reviews} />

      {gap("th-reviews")}

      {/* Itineraries and travel guides from the blog (16 Dec 2026). */}
      <DestinationPostRows destination={destination} page="experiences" />
      {gap("th-post-guides")}

      {/* The page's own HTML design, else the travel information tabs (16 Dec 2026). */}
      {page.infoHtml || page.info ? (
        <section aria-labelledby="info-title" className="mt-12 bg-cloud py-12 md:mt-16 md:py-16">
          <div className="wrap flex flex-col gap-10">
            <h2 id="info-title" className="font-display text-title font-bold tracking-[-0.03em]">
              {page.titles.info}
            </h2>
            {page.infoHtml ? <CustomHtmlFrame html={page.infoHtml} title={page.titles.info} /> : <TravelInfo name={name} info={page.info!} />}
          </div>
        </section>
      ) : null}

      {gap("th-info")}

      {/* Same story box as the main page; its own cards, else the main page's. */}
      {page.guides.length ? (
        <div className="pt-12 md:pt-16">
          <Handbook name={name} guides={page.guides} title={page.titles.guides} />
        </div>
      ) : null}
      {gap("th-guides")}

      {recommended.length ? (
        <section className="pt-12 md:pt-16">
          <Rail label={`Recommended things to do in ${name}`} heading={{ id: "rec-title", title: `Recommended things to do in ${name}` }}>
            {recommended.map((l) => (
              <div key={l.id} className={RAIL_ITEM}>
                <TourCard listing={l} sizes={RAIL_SIZES} />
              </div>
            ))}
          </Rail>
        </section>
      ) : null}

      {gap("things-recommended")}

      <FaqWithCallback title={page.titles.faqs} faqs={page.faqs} callback={page.callback} />
      {gap("th-faqs")}

      {/* Same cards as the main page; a destination's card opens its Things to do page. */}
      <Nearby nearby={page.nearby} title={page.titles.nearby} />
      {gap("th-nearby")}

      <WhyChoose why={page.why} title={page.titles.why} />
      {gap("th-why")}

      {tagGroups.length ? (
        <div className="wrap py-12 md:py-14">
          <TagGroups groups={tagGroups} title={page.titles.links} />
        </div>
      ) : null}

      <MoreExploreLinks sections={page.moreLinks} />
      {gap("th-links")}

      <EnquiryDialog title="Talk to a local expert">
        <EnquirySection title="Talk to a local expert" inDialog />
      </EnquiryDialog>

      <JsonLd data={structuredData(destination, things, page.faqs)} />
    </SiteShell>
    </PhotoTextScope>
  );
}

/** Breadcrumb, FAQ and the list of things to do. */
function structuredData(destination: Destination, things: Destination["listings"], faqs: Destination["faqs"]) {
  const url = `${siteConfig.url}${destinationSectionPath(destination.slug, "experiences")}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      breadcrumbLd(destinationSectionTrail(destination), { label: SECTION_CRUMB_LABEL.experiences, url }),
      ...(faqs.length
        ? [{ "@type": "FAQPage", url, mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })) }]
        : []),
      {
        "@type": "ItemList",
        url,
        itemListElement: things.map((l, i) => ({ "@type": "ListItem", position: i + 1, name: l.title, url: `${siteConfig.url}${l.href}` })),
      },
    ],
  };
}
