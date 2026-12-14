import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { siteConfig } from "@/config/site";
import { getDestination, listLiveDestinationSlugs } from "@/features/destinations/server/destinations.service";
import type { Destination } from "@/content/destinations/schema";
import { destinationPath, destinationSectionPath } from "@/content/destinations/slugs";
import { resolveSitePath } from "@/content/routes";
import { DestinationHero, type Crumb } from "@/features/destinations/components/destination-hero";
import { DestinationTabs, tabCounts } from "@/features/destinations/components/destination-tabs";
import { StickyTabs } from "@/features/destinations/components/sticky-tabs";
import { HubBrowser } from "@/features/destinations/components/hub-browser";
import { Handbook } from "@/features/destinations/components/handbook";
import { Attractions, FaqWithCallback, HubReviews, Nearby, ItineraryCard, SectionHead, WhyChoose } from "@/features/destinations/components/hub-sections";
import { hubStats, RAIL_ITEM, RAIL_SIZES } from "@/features/destinations/components/hub-stats";
import { TourCard } from "@/features/destinations/components/tour-card";
import { TravelInfo } from "@/features/destinations/components/travel-info";
import { toursPageContent } from "@/features/destinations/sub-page";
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

export async function generateMetadata({ params }: PageProps<"/destinations/[slug]/tours">): Promise<Metadata> {
  const destination = await getDestination((await params).slug);
  if (!destination) return {};
  const path = destinationSectionPath(destination.slug, "tours");
  // Its own title and description, else the standard title and the main page's description.
  const { title, description } = toursPageContent(destination).seo;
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
      ...(destination.hero.images[0] && { images: [await sharePhoto(destination.hero.images[0].src, destination.hero.images[0].alt)] }),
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
  const crumbs: Crumb[] = [
    { label: "Home", href: "/" },
    { label: name, href: destinationPath(destination.slug) },
  ];
  // Every tour and experience here with the "Top tours" label (14 Dec 2026).
  const popular = destination.popular;
  const stats = hubStats(destination);
  // "Top … experiences": the things to do carrying the label chosen for that row on the
  // Things to do page (Top rated unless changed), the same row as there (14 Dec 2026).
  const experiences = destination.outings.filter((l) => l.labels.includes(destination.sectionLabels.topThings));
  // Multi-day tours, shortest first, drawn as their route.
  const itineraries = destination.itineraries;
  const seeAll = (href: string, label: string) => (
    <Link href={href} className="inline-flex shrink-0 items-center font-display font-semibold whitespace-nowrap underline decoration-mandarin decoration-2 underline-offset-[6px]">
      {label}
    </Link>
  );
  // The tours on this page carrying the label chosen for the row (Recommended unless changed),
  // in the page's order. None = no row (decided 14 Dec 2026).
  const recommended = listings.filter((l) => l.labels.includes(destination.sectionLabels.recommended));
  const tagGroups = page.tagGroups.map((g) => ({ title: g.title, links: g.links.map((l) => ({ label: l.label, href: resolveSitePath(l.href) })) }));

  return (
    <PhotoTextScope data={destination}>
    <SiteShell section="/destinations/" enquiry={false}>
      <DestinationHero
        destination={destination}
        crumbs={crumbs}
        stats={stats}
        toursHref="#tours"
        current="Tours"
        title={page.title}
        tagline={page.tagline}
        intro={page.intro}
        tabs={
          // Same glass bar as the destination page; its sticky copy stays under the header.
          <StickyTabs floating={<DestinationTabs slug={destination.slug} current="tours" counts={tabCounts(destination)} variant="float" />}>
            <DestinationTabs slug={destination.slug} current="tours" counts={tabCounts(destination)} variant="glass" />
          </StickyTabs>
        }
      />

      {popular.length ? (
        <section aria-labelledby="popular-title" className="flex flex-col gap-10 pt-12 pb-12 md:pt-14 md:pb-16">
          <Rail label={`Popular ${name} tours`} heading={{ id: "popular-title", title: `Popular ${name} tours` }}>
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
        <HubBrowser name={name} categories={destination.categories} listings={listings} interlude={destination.interlude} />
      </section>


      {experiences.length ? (
        <section id="experiences" aria-labelledby="experiences-title" className="flex scroll-mt-28 md:scroll-mt-36 flex-col gap-10 pt-14 pb-12 md:pt-18 md:pb-16">
          <Rail label={`Top ${name} experiences`} heading={{ id: "experiences-title", title: `Top ${name} experiences`, action: seeAll(destinationSectionPath(destination.slug, "experiences"), "See all") }}>
            {experiences.map((l) => (
              <div key={l.id} className={RAIL_ITEM}>
                <TourCard listing={l} sizes={RAIL_SIZES} />
              </div>
            ))}
          </Rail>
        </section>
      ) : null}

      {/* The attractions with the label chosen for this row on the Tours page tab (Popular unless changed). */}
      <Attractions name={name} slug={destination.slug} attractions={destination.attractions.filter((a) => a.labels.includes(destination.sectionLabels.toursAttractions))} action={seeAll(destinationSectionPath(destination.slug, "attractions"), "See all")} />

      <HubReviews name={name} rating={stats.rating} reviewCount={stats.reviews} reviews={page.reviews} title={page.titles.reviews} />

      {page.info ? (
        <section aria-labelledby="info-title" className="bg-cloud py-12 md:py-16">
          <div className="flex flex-col gap-10">
            <SectionHead id="info-title" title={page.titles.info} />
            <div className="wrap">
              <TravelInfo name={name} info={page.info} />
            </div>
          </div>
        </section>
      ) : null}

      {itineraries.length ? (
        <section aria-labelledby="itineraries-title" className="flex flex-col gap-10 pt-12 md:pt-16">
          <Rail label={`${name} travel itineraries`} heading={{ id: "itineraries-title", title: `${name} travel itineraries` }}>
            {itineraries.map((it) => (
              <div key={it.title} className="w-[80vw] max-w-[21rem] shrink-0 snap-start sm:w-[21rem]">
                <ItineraryCard itinerary={it} />
              </div>
            ))}
          </Rail>
        </section>
      ) : null}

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
  const crumbs = [
    { name: "Home", item: `${siteConfig.url}/` },
    { name: destination.name, item: `${siteConfig.url}${destinationPath(destination.slug)}` },
    { name: "Tours", item: url },
  ];
  return {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "BreadcrumbList", itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, ...c })) },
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
