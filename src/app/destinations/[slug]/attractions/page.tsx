import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { siteConfig } from "@/config/site";
import { getDestination, listLiveDestinationSlugs } from "@/features/destinations/server/destinations.service";
import type { Destination } from "@/content/destinations/schema";
import { destinationPath, destinationSectionPath } from "@/content/destinations/slugs";
import { resolveSitePath } from "@/content/routes";
import { DestinationHero } from "@/features/destinations/components/destination-hero";
import { DestinationTabs, tabCounts } from "@/features/destinations/components/destination-tabs";
import { FaqWithCallback, HubReviews, Nearby, ItineraryCard, WhyChoose } from "@/features/destinations/components/hub-sections";
import { Handbook } from "@/features/destinations/components/handbook";
import { attractionRowTitles, subPageContent } from "@/features/destinations/sub-page";
import { hubStats, RAIL_ITEM, RAIL_SIZES } from "@/features/destinations/components/hub-stats";
import { PlacesBrowser } from "@/features/destinations/components/places-browser";
import { StickyTabs } from "@/features/destinations/components/sticky-tabs";
import { TourCard } from "@/features/destinations/components/tour-card";
import { TravelInfo } from "@/features/destinations/components/travel-info";
import { EnquiryDialog } from "@/features/enquiry/components/enquiry-dialog";
import { EnquirySection } from "@/features/enquiry/components/enquiry-section";
import { TagGroups } from "@/features/experiences/components/tag-groups";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { JsonLd } from "@/ui/json-ld";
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
  const { title, description } = subPageContent(destination, "attractions").seo;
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
      ...(destination.hero.images[0] && { images: [await sharePhoto(destination.hero.images[0].src, destination.hero.images[0].alt)] }),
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
  const overview = destinationPath(slug);
  const toursHref = destinationSectionPath(slug, "tours");
  const experiencesHref = destinationSectionPath(slug, "experiences");
  const placesHref = destinationSectionPath(slug, "attractions");
  const stats = hubStats(destination);
  const things = destination.outings;
  // "Top … experiences": the things to do carrying the label chosen for that row on the
  // Things to do page (Top rated unless changed), the same row as there (14 Dec 2026).
  const topThings = things.filter((l) => l.labels.includes(destination.sectionLabels.topThings));
  // Every tour and experience here with the "Top tours" label (14 Dec 2026).
  const popularTours = destination.popular;
  // "More … tours": the Tours page's tours with the label chosen on the Attractions page tab
  // (Recommended unless changed), in that page's order; hidden when none (Phase 3, 14 Dec 2026).
  const moreTours = listings.filter((l) => l.labels.includes(destination.sectionLabels.attractionsTours));
  const itineraries = destination.itineraries;
  const tagGroups = page.tagGroups.map((g) => ({ title: g.title, links: g.links.map((l) => ({ label: l.label, href: resolveSitePath(l.href) })) }));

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
        crumbs={[
          { label: "Home", href: "/" },
          { label: name, href: overview },
        ]}
        stats={stats}
        toursHref="#places"
        cta="Browse all places"
        current="Places to visit"
        title={page.title}
        tagline={page.tagline}
        intro={page.intro}
        tabs={
          <StickyTabs floating={<DestinationTabs slug={slug} current="attractions" counts={tabCounts(destination)} variant="float" />}>
            <DestinationTabs slug={slug} current="attractions" counts={tabCounts(destination)} variant="glass" />
          </StickyTabs>
        }
      />

      {topThings.length ? (
        <section className="pt-12 md:pt-14">
          <Rail label={rows.topThings} heading={{ id: "top-exp-title", title: rows.topThings, action: seeAll(experiencesHref, "See all") }}>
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
          <Rail label={rows.popular} heading={{ id: "pop-title", title: rows.popular, action: seeAll(toursHref, "See all") }}>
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

      {itineraries.length ? (
        <section className="pt-12 md:pt-16">
          <Rail label={rows.itineraries} heading={{ id: "itin-title", title: rows.itineraries }}>
            {itineraries.map((it) => (
              <div key={it.title} className="w-[80vw] max-w-84 shrink-0 snap-start sm:w-84">
                <ItineraryCard itinerary={it} />
              </div>
            ))}
          </Rail>
        </section>
      ) : null}

      <div className="pt-12 md:pt-16">
        <HubReviews name={name} rating={stats.rating} reviewCount={stats.reviews} reviews={page.reviews} title={page.titles.reviews} />
      </div>

      {page.info ? (
        <section aria-labelledby="info-title" className="bg-cloud py-12 md:py-16">
          <div className="wrap flex flex-col gap-10">
            <h2 id="info-title" className="font-display text-title font-bold tracking-[-0.03em]">
              {page.titles.info}
            </h2>
            <TravelInfo name={name} info={page.info} />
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
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { name: "Home", item: `${siteConfig.url}/` },
          { name: destination.name, item: `${siteConfig.url}${destinationPath(destination.slug)}` },
          { name: "Places to visit", item: url },
        ].map((c, i) => ({ "@type": "ListItem", position: i + 1, ...c })),
      },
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
