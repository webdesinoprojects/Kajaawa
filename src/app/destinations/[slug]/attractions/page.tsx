import { liveTitledGroups } from "@/features/links/server/live-links";
import { breadcrumbLd, destinationSectionTrail, SECTION_CRUMB_LABEL } from "@/features/breadcrumbs/breadcrumbs";
import type { Metadata } from "next";
import { destinationReviews } from "@/features/destinations/server/hub-reviews";
import Link from "next/link";
import { notFound } from "next/navigation";
import { siteConfig } from "@/config/site";
import { getDestination, listLiveDestinationSlugs } from "@/features/destinations/server/destinations.service";
import type { Destination } from "@/content/destinations/schema";
import { destinationSectionPath } from "@/content/destinations/slugs";
import { DestinationHero } from "@/features/destinations/components/destination-hero";
import { DestinationTabs, tabCounts } from "@/features/destinations/components/destination-tabs";
import { FaqWithCallback, HubReviews, Nearby, WhyChoose } from "@/features/destinations/components/hub-sections";
import { Handbook } from "@/features/destinations/components/handbook";
import { attractionRowTitles, popularToursStandard, subPageContent, toursThingsStandard } from "@/features/destinations/sub-page";
import { getLabels } from "@/features/settings/server/settings.service";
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
  return (await listLiveDestinationSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/destinations/[slug]/attractions">): Promise<Metadata> {
  const destination = await getDestination((await params).slug);
  if (!destination) return {};
  const path = destinationSectionPath(destination.slug, "attractions");
  // Its own Google title and description, else the standard title and its intro.
  const { title, description, image } = subPageContent(destination, "attractions").seo;
  return {
    title,
    description,
    alternates: { canonical: path },
    // Sample content until the admin dashboard publishes real attractions.
    robots: { index: false, follow: true },
    openGraph: {
      type: "website",
      url: path,
      siteName: siteConfig.name,
      title,
      description,
      // The destination's own photo in link previews, as on its main page.
      ...(image && { images: [await sharePhoto(image.src, image.alt)] }),
      locale: "en_US",
    },
  };
}

/**
 * Places to visit in <destination>: cover, intro, top experiences, popular tours,
 * every place with sticky multi-select theme filters, then itineraries, reviews,
 * travel information, guides, more tours, FAQ, nearby places and tags.
 */
export default async function DestinationAttractionsPage({ params }: PageProps<"/destinations/[slug]/attractions">) {
  const destination = await getDestination((await params).slug);
  if (!destination) notFound();

  const { name, slug, listings, attractions } = destination;
  // The Attractions page's own title, intro, reviews, info, FAQs…; each falls back to the main page's.
  const page = subPageContent(destination, "attractions");
  // Its row titles: typed on the Attractions page tab, else the standard ones (Phase 5).
  const rows = attractionRowTitles(name, destination.attractionsPage.rows);
  const toursHref = destinationSectionPath(slug, "tours");
  const experiencesHref = destinationSectionPath(slug, "experiences");
  const placesHref = destinationSectionPath(slug, "attractions");
  const reviews = await destinationReviews(destination, "all");
  const stats = hubStats(destination, reviews);
  // The first number under the photos counts the places; the rating, days and price are
  // the destination's tours, as on its other pages (15 Dec 2026).
  // Each row takes only the tours and experiences that tick this page ("Show on"), and the
  // row's label picks which of them (user's decision, 16 Dec 2026). Those ticking only this
  // page join the experiences row (experiences) or the tours row (tours), at the end.
  const onThisPage = (l: { pages: readonly string[] }) => l.pages.includes("attractions");
  const extraThings = destination.attractionsOnly.filter((l) => l.kind === "experience");
  const extraTours = destination.attractionsOnly.filter((l) => l.kind === "tour");
  // Each row under the photo has its own label, chosen on the Attractions page tab (18 Dec
  // 2026), and is named after it unless a title is typed there, like the Tours page's rows.
  const labels = await getLabels();
  const labelOf = (id: string) => labels.find((l) => l.id === id);
  const { attractionsThings, attractionsPopular } = destination.sectionLabels;
  // "Top … experiences": the things to do with its label (Top rated unless changed), in the Things to do order.
  const topThings = [...destination.outings, ...extraThings].filter((l) => onThisPage(l) && l.labels.includes(attractionsThings));
  // "Popular … tours": the tours and experiences with its label (Popular unless changed),
  // the Tours page's first in its order, then the rest.
  const seen = new Set<string>();
  const popularTours = [...listings, ...destination.outings, ...destination.attractionsOnly].filter(
    (l) => onThisPage(l) && l.labels.includes(attractionsPopular) && !seen.has(l.id) && seen.add(l.id),
  );
  const topThingsTitle = destination.attractionsPage.rows.topThings || toursThingsStandard(name, labelOf(attractionsThings));
  const popularTitle = destination.attractionsPage.rows.popular || popularToursStandard(name, labelOf(attractionsPopular));
  // "More … tours": the Tours page's tours with the label chosen on the Attractions page tab
  // (Recommended unless changed), in that page's order; hidden when none (Phase 3, 14 Dec 2026).
  const moreTours = [...listings, ...extraTours].filter((l) => onThisPage(l) && l.labels.includes(destination.sectionLabels.attractionsTours));
  // Links to pages that aren't live are left out (17 Dec 2026).
  const tagGroups = await liveTitledGroups(page.tagGroups);

  const seeAll = (href: string, label: string) => (
    <Link href={href} className="inline-flex shrink-0 items-center font-display font-semibold whitespace-nowrap underline decoration-mandarin decoration-2 underline-offset-[6px]">
      {label}
    </Link>
  );

  return (
    <PhotoTextScope data={destination}>
    <SiteShell section="/destinations/" enquiry={false}>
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
          <StickyTabs floating={<DestinationTabs slug={slug} current="attractions" counts={tabCounts(destination)} variant="float" />}>
            <DestinationTabs slug={slug} current="attractions" counts={tabCounts(destination)} variant="glass" />
          </StickyTabs>
        }
      />

      {topThings.length ? (
        <section className="pt-12 md:pt-14">
          <Rail label={topThingsTitle} heading={{ id: "top-exp-title", title: topThingsTitle, action: seeAll(experiencesHref, "See all") }}>
            {topThings.map((l) => (
              <div key={l.id} className={RAIL_ITEM}>
                <TourCard listing={l} sizes={RAIL_SIZES} />
              </div>
            ))}
          </Rail>
        </section>
      ) : null}

      {popularTours.length ? (
        <section className="pt-12 md:pt-14">
          <Rail label={popularTitle} heading={{ id: "pop-title", title: popularTitle, action: seeAll(toursHref, "See all") }}>
            {popularTours.map((l) => (
              <div key={l.id} className={RAIL_ITEM}>
                <TourCard listing={l} sizes={RAIL_SIZES} />
              </div>
            ))}
          </Rail>
        </section>
      ) : null}

      {/* Every place, with sticky theme filters. */}
      <section id="places" aria-labelledby="places-title" className="mt-12 scroll-mt-28 bg-cloud pt-12 pb-14 md:mt-16 md:scroll-mt-36 md:pt-16 md:pb-16">
        <div className="wrap pb-6">
          <h2 id="places-title" className="font-display text-title font-bold tracking-[-0.03em]">
            {rows.places}
          </h2>
        </div>
        <PlacesBrowser name={name} attractions={attractions} themes={destination.attractionThemes} placesBase={placesHref} />
      </section>

      {/* Itineraries and travel guides from the blog (16 Dec 2026). */}
      <DestinationPostRows destination={destination} page="attractions" />

      <div className="pt-12 md:pt-16">
        <HubReviews name={name} rating={stats.rating} reviewCount={stats.reviews} reviews={reviews} title={page.titles.reviews} />
      </div>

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

      {/* Same story box as the main page; its own cards, else the main page's. */}
      {page.guides.length ? (
        <div className="pt-12 md:pt-16">
          <Handbook name={name} guides={page.guides} title={page.titles.guides} />
        </div>
      ) : null}

      {moreTours.length ? (
        <section className="pt-12 md:pt-16">
          <Rail label={rows.moreTours} heading={{ id: "more-title", title: rows.moreTours }}>
            {moreTours.map((l) => (
              <div key={l.id} className={RAIL_ITEM}>
                <TourCard listing={l} sizes={RAIL_SIZES} />
              </div>
            ))}
          </Rail>
        </section>
      ) : null}

      <FaqWithCallback title={page.titles.faqs} faqs={page.faqs} callback={page.callback} />

      {/* Same cards as the main page; a destination's card opens its Attractions page. */}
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
