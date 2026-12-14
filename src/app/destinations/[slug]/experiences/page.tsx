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
import { Attractions, FaqWithCallback, HubReviews, Nearby, ItineraryCard, WhyChoose } from "@/features/destinations/components/hub-sections";
import { Handbook } from "@/features/destinations/components/handbook";
import { subPageContent } from "@/features/destinations/sub-page";
import { hubStats, RAIL_ITEM, RAIL_SIZES } from "@/features/destinations/components/hub-stats";
import { StickyTabs } from "@/features/destinations/components/sticky-tabs";
import { ThingsBrowser } from "@/features/destinations/components/things-browser";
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

export async function generateMetadata({ params }: PageProps<"/destinations/[slug]/experiences">): Promise<Metadata> {
  const destination = await getDestination((await params).slug);
  if (!destination) return {};
  const path = destinationSectionPath(destination.slug, "experiences");
  // Its own Google title and description, else the standard title and its intro.
  const { title, description } = subPageContent(destination, "things").seo;
  return {
    title,
    description,
    alternates: { canonical: path },
    // Sample content until the admin dashboard publishes real experiences.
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
 * Things to Do in <destination>: cover, intro, top experiences, every thing to do
 * with sticky multi-select theme filters, then tours, attractions, reviews,
 * itineraries, travel information, guides, FAQ, nearby places and tags.
 */
export default async function DestinationThingsToDoPage({ params }: PageProps<"/destinations/[slug]/experiences">) {
  const destination = await getDestination((await params).slug);
  if (!destination) notFound();

  const { name, slug } = destination;
  // The Things to do page's own title, intro, reviews, info, FAQs…; each falls back to the main page's.
  const page = subPageContent(destination, "things");
  const overview = destinationPath(slug);
  const toursHref = destinationSectionPath(slug, "tours");
  // The reviews band keeps the destination's number (tours and experiences); the numbers
  // under the photos describe this page's things to do (14 Dec 2026).
  const stats = hubStats(destination);
  const thingStats = hubStats(destination, "things");
  // The picked things to do (experiences and short tours), in the admin's order.
  const things = destination.outings;
  // The two rows: the things to do carrying the label chosen for each (Top rated and
  // Recommended unless changed), in this page's order. A row with none is hidden (14 Dec 2026).
  const top = things.filter((l) => l.labels.includes(destination.sectionLabels.topThings));
  const recommended = things.filter((l) => l.labels.includes(destination.sectionLabels.recommendedThings));
  // Every tour and experience here with the "Top tours" label (14 Dec 2026).
  const popularTours = destination.popular;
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
      {/* Breadcrumb, title, full-width cover, the destination's tabs. */}
      <DestinationHero
        destination={destination}
        crumbs={[
          { label: "Home", href: "/" },
          { label: name, href: overview },
        ]}
        stats={thingStats}
        toursHref="#all"
        cta="Browse all things to do"
        current="Things to do"
        title={page.title}
        tagline={page.tagline}
        intro={page.intro}
        tabs={
          <StickyTabs floating={<DestinationTabs slug={slug} current="experiences" counts={tabCounts(destination)} variant="float" />}>
            <DestinationTabs slug={slug} current="experiences" counts={tabCounts(destination)} variant="glass" />
          </StickyTabs>
        }
      />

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

      {/* Every thing to do, with sticky theme filters. */}
      <section id="all" aria-labelledby="all-title" className="scroll-mt-28 bg-cloud pt-12 pb-14 md:scroll-mt-36 md:pt-16 md:pb-16">
        <div className="wrap pb-6">
          <h2 id="all-title" className="font-display text-title font-bold tracking-[-0.03em]">
            Top things to do in {name}
          </h2>
        </div>
        <ThingsBrowser name={name} experiences={things} themes={destination.experienceThemes} />
      </section>

      {popularTours.length ? (
        <section className="pt-12 md:pt-16">
          <Rail label={`Popular ${name} tours`} heading={{ id: "pop-title", title: `Popular ${name} tours`, action: seeAll(toursHref, "See all") }}>
            {popularTours.map((l) => (
              <div key={l.id} className={RAIL_ITEM}>
                <TourCard listing={l} sizes={RAIL_SIZES} />
              </div>
            ))}
          </Rail>
        </section>
      ) : null}

      {/* The attractions with the label chosen for this row on the Things to do page tab (Popular unless changed). */}
      <Attractions name={name} slug={destination.slug} attractions={destination.attractions.filter((a) => a.labels.includes(destination.sectionLabels.thingsAttractions))} action={seeAll(destinationSectionPath(slug, "attractions"), "See all")} />

      <HubReviews name={name} rating={stats.rating} reviewCount={stats.reviews} reviews={page.reviews} title={page.titles.reviews} />

      {itineraries.length ? (
        <section className="pt-12 md:pt-16">
          <Rail label={`Best ${name} travel itineraries`} heading={{ id: "itin-title", title: `Best ${name} travel itineraries` }}>
            {itineraries.map((it) => (
              <div key={it.title} className="w-[80vw] max-w-[21rem] shrink-0 snap-start sm:w-[21rem]">
                <ItineraryCard itinerary={it} />
              </div>
            ))}
          </Rail>
        </section>
      ) : null}

      {page.info ? (
        <section aria-labelledby="info-title" className="mt-12 bg-cloud py-12 md:mt-16 md:py-16">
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

      <FaqWithCallback title={page.titles.faqs} faqs={page.faqs} callback={page.callback} />

      {/* Same cards as the main page; a destination's card opens its Things to do page. */}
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
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { name: "Home", item: `${siteConfig.url}/` },
          { name: destination.name, item: `${siteConfig.url}${destinationPath(destination.slug)}` },
          { name: "Things to do", item: url },
        ].map((c, i) => ({ "@type": "ListItem", position: i + 1, ...c })),
      },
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
