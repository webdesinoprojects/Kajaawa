import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { siteConfig } from "@/config/site";
import { getDestination, listLiveDestinationSlugs } from "@/features/destinations/server/destinations.service";
import type { Destination } from "@/content/destinations/schema";
import { destinationPath, destinationSectionPath } from "@/content/destinations/slugs";
import { experiencePath } from "@/content/experiences/slugs";
import { resolveSitePath } from "@/content/routes";
import { DestinationHero, type Crumb } from "@/features/destinations/components/destination-hero";
import { DestinationTabs, tabCounts } from "@/features/destinations/components/destination-tabs";
import { StickyTabs } from "@/features/destinations/components/sticky-tabs";
import { HubBrowser } from "@/features/destinations/components/hub-browser";
import { Attractions, FaqWithCallback, GuideCard, HubReviews, Nearby, ItineraryCard, SectionHead, WhyChoose } from "@/features/destinations/components/hub-sections";
import { hubStats, RAIL_ITEM, RAIL_SIZES } from "@/features/destinations/components/hub-stats";
import { TourCard } from "@/features/destinations/components/tour-card";
import { TravelInfo } from "@/features/destinations/components/travel-info";
import { EnquiryDialog } from "@/features/enquiry/components/enquiry-dialog";
import { EnquirySection } from "@/features/enquiry/components/enquiry-section";
import { SmoothAnchor } from "@/features/experiences/components/smooth-anchor";
import { TagGroups } from "@/features/experiences/components/tag-groups";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { JsonLd } from "@/ui/json-ld";
import { Rail } from "@/ui/rail";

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
  const title = `${destination.name} Tour Packages`;
  return {
    title,
    description: destination.seo.description,
    alternates: { canonical: path },
    // Sample content until the admin dashboard publishes real tours.
    robots: { index: false, follow: true },
    openGraph: {
      type: "website",
      url: path,
      siteName: siteConfig.name,
      title,
      description: destination.seo.description,
      ...(destination.hero.images[0] && { images: [{ url: destination.hero.images[0].src }] }),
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
  const crumbs: Crumb[] = [
    { label: "Home", href: "/" },
    { label: name, href: destinationPath(destination.slug) },
  ];
  const popular = listings.filter((l) => l.popular);
  const stats = hubStats(destination);
  // Short outings (a day or less) are "experiences".
  const experiences = listings.filter((l) => l.days === 1);
  // Multi-day tours, shortest first, drawn as their route.
  const itineraries = destination.itineraries;
  const overview = destinationPath(destination.slug);
  const seeAll = (href: string, label: string) => (
    <Link href={href} className="inline-flex shrink-0 items-center font-display font-semibold whitespace-nowrap underline decoration-mandarin decoration-2 underline-offset-[6px]">
      {label}
    </Link>
  );
  // Highest rated first, ties broken by how many people rated them.
  const recommended = [...listings].sort((a, b) => b.rating.average - a.rating.average || b.rating.count - a.rating.count).slice(0, 6);
  const tagGroups = destination.tagGroups.map((g) => ({ title: g.title, links: g.links.map((l) => ({ label: l.label, href: resolveSitePath(l.href) })) }));

  return (
    <SiteShell section="/destinations/" enquiry={false}>
      <DestinationHero
        destination={destination}
        crumbs={crumbs}
        stats={stats}
        toursHref="#tours"
        current="Tours"
        tabs={
          // Same glass bar as the destination page; its sticky copy stays under the header.
          <StickyTabs floating={<DestinationTabs slug={destination.slug} current="tours" counts={tabCounts(destination)} variant="float" />}>
            <DestinationTabs slug={destination.slug} current="tours" counts={tabCounts(destination)} variant="glass" />
          </StickyTabs>
        }
      />

      {popular.length ? (
        <section aria-labelledby="popular-title" className="flex flex-col gap-10 pt-20 pb-20 md:pt-24 md:pb-28">
          <Rail label={`Popular ${name} tours`} heading={{ id: "popular-title", title: `Popular ${name} tours` }}>
            {popular.map((l) => (
              <div key={l.id} className={RAIL_ITEM}>
                <TourCard listing={l} sizes={RAIL_SIZES} />
              </div>
            ))}
          </Rail>
        </section>
      ) : null}

      <section id="tours" aria-labelledby="tours-title" className="scroll-mt-28 bg-cloud pt-20 pb-24 md:scroll-mt-36 md:pt-28 md:pb-32">
        <div className="wrap pb-8">
          <h2 id="tours-title" className="font-display text-title font-bold tracking-[-0.03em]">
            {name} tour packages
          </h2>
        </div>
        <HubBrowser name={name} categories={destination.categories} listings={listings} interlude={destination.interlude} />
      </section>

      {experiences.length ? (
        <section id="experiences" aria-labelledby="experiences-title" className="flex scroll-mt-28 md:scroll-mt-36 flex-col gap-10 pt-24 pb-20 md:pt-32 md:pb-28">
          <Rail label={`Top ${name} experiences`} heading={{ id: "experiences-title", title: `Top ${name} experiences`, action: <SmoothAnchor href="#tours" className="inline-flex shrink-0 items-center font-display font-semibold whitespace-nowrap underline decoration-mandarin decoration-2 underline-offset-[6px]">
                See all
              </SmoothAnchor> }}>
            {experiences.map((l) => (
              <div key={l.id} className={RAIL_ITEM}>
                <TourCard listing={l} sizes={RAIL_SIZES} />
              </div>
            ))}
          </Rail>
        </section>
      ) : null}

      <Attractions name={name} slug={destination.slug} attractions={destination.attractions} action={seeAll(destinationSectionPath(destination.slug, "attractions"), "See all")} />

      <HubReviews name={name} rating={stats.rating} reviewCount={stats.reviews} reviews={destination.reviews} />

      {destination.info ? (
        <section aria-labelledby="info-title" className="bg-cloud py-20 md:py-28">
          <div className="flex flex-col gap-10">
            <SectionHead id="info-title" title={`Important information about ${name}`} />
            <div className="wrap">
              <TravelInfo name={name} info={destination.info} />
            </div>
          </div>
        </section>
      ) : null}

      {itineraries.length ? (
        <section aria-labelledby="itineraries-title" className="flex flex-col gap-10 pt-20 md:pt-28">
          <Rail label={`${name} travel itineraries`} heading={{ id: "itineraries-title", title: `${name} travel itineraries` }}>
            {itineraries.map((it) => (
              <div key={it.title} className="w-[80vw] max-w-[21rem] shrink-0 snap-start sm:w-[21rem]">
                <ItineraryCard itinerary={it} />
              </div>
            ))}
          </Rail>
        </section>
      ) : null}

      {destination.guides.length ? (
        <section aria-labelledby="guides-title" className="flex flex-col gap-10 py-20 md:py-28">
          <Rail label={`${name} travel guide`} heading={{ id: "guides-title", title: `${name} travel guide`, action: seeAll(`${overview}#handbook`, "See all") }}>
            {destination.guides.map((g) => (
              <div key={g.title} className={RAIL_ITEM}>
                <GuideCard guide={g} />
              </div>
            ))}
          </Rail>
        </section>
      ) : null}

      <section aria-labelledby="recommended-title" className="flex flex-col gap-10 pb-20 md:pb-28">
        <Rail label={`Recommended ${name} tours`} heading={{ id: "recommended-title", title: `Recommended ${name} tours` }}>
          {recommended.map((l) => (
            <div key={l.id} className={RAIL_ITEM}>
              <TourCard listing={l} sizes={RAIL_SIZES} />
            </div>
          ))}
        </Rail>
      </section>

      <FaqWithCallback title={`Questions about ${name} tours`} faqs={destination.faqs} callback={destination.callback} />

      <Nearby nearby={destination.nearby} variant="arches" />

      <WhyChoose why={destination.why} />

      {tagGroups.length ? (
        <div className="wrap py-20 md:py-24">
          <TagGroups groups={tagGroups} title={`More from ${name}`} />
        </div>
      ) : null}

      {/* "Talk to a local expert", "Get a callback" and "Send Enquiry" open the enquiry form as a popup. */}
      <EnquiryDialog title="Talk to a local expert">
        <EnquirySection title="Talk to a local expert" inDialog />
      </EnquiryDialog>

      <JsonLd data={structuredData(destination)} />
    </SiteShell>
  );
}

/** Breadcrumb, FAQ and the tour list. No rating markup while tours and reviews are sample content. */
function structuredData(destination: Destination) {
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
        "@type": "ItemList",
        url,
        itemListElement: destination.listings.map((l, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: l.title,
          url: `${siteConfig.url}${experiencePath(l.experience)}`,
        })),
      },
    ],
  };
}
