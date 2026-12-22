import { liveTitledGroups } from "@/features/links/server/live-links";
import { breadcrumbLd, destinationTrail } from "@/features/breadcrumbs/breadcrumbs";
import type { Metadata } from "next";
import { destinationReviews } from "@/features/destinations/server/hub-reviews";
import Link from "next/link";
import { notFound } from "next/navigation";
import { siteConfig } from "@/config/site";
import { getDestination, getHubCabs, listLiveDestinationSlugs } from "@/features/destinations/server/destinations.service";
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
import { pagePhotosLd } from "@/features/media/server/photo-ld";
import { sharePhoto } from "@/features/media/server/photo-text";
import { sharePhotoOf } from "@/features/destinations/sub-page";
import { getLabels } from "@/features/settings/server/settings.service";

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

export async function generateMetadata({ params }: PageProps<"/destinations/[slug]">): Promise<Metadata> {
  const destination = await getDestination((await params).slug);
  if (!destination) return {};
  // The share photo: the one chosen in Search engines, else the first big photo (15 Dec 2026).
  const share = sharePhotoOf(destination);
  const path = destinationPath(destination.slug);
  return {
    title: destination.seo.title,
    description: destination.seo.description,
    alternates: { canonical: path },
    // Sample content until the admin dashboard publishes real tours.
    robots: { index: false, follow: true },
    openGraph: {
      type: "website",
      url: path,
      siteName: siteConfig.name,
      title: destination.seo.title,
      description: destination.seo.description,
      ...(share && { images: [await sharePhoto(share.src, share.alt)] }),
      locale: "en_US",
    },
    twitter: { card: "summary_large_image" },
  };
}

/**
 * The destination page: everything about the place, with a way into each kind of
 * thing to book. Tours have their own page (/destinations/<slug>/tours/) and cabs
 * open the site's cab pages. Experiences and attractions are sections here until
 * their own detailed pages are ready.
 */
export default async function DestinationPage({ params }: PageProps<"/destinations/[slug]">) {
  const destination = await getDestination((await params).slug);
  if (!destination) notFound();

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
    { label: `${name} tours`, count: listings.length, unit: "packages, a day to a week", href: toursHref, image: destination.hero.images[0]! },
    ...(experiences.length ? [{ label: "Things to do", count: experiences.length, unit: "day experiences", href: destinationSectionPath(destination.slug, "experiences"), image: experiences[0]!.images[0]! }] : []),
    ...(attractions.length ? [{ label: "Attractions", count: attractions.length, unit: "places to see", href: destinationSectionPath(destination.slug, "attractions"), image: attractions[0]!.image }] : []),
    ...(cabs.length ? [{ label: "Cabs", count: cabs.length, unit: "routes with drivers", href: destinationSectionPath(destination.slug, "cabs"), image: cabs[0]!.image }] : []),
  ];

  const seeAll = (href: string, label: string) => (
    <Link href={href} className="inline-flex shrink-0 items-center font-display font-semibold whitespace-nowrap underline decoration-mandarin decoration-2 underline-offset-[6px]">
      {label}
    </Link>
  );

  return (
    <PhotoTextScope data={[destination, cabs]}>
    <SiteShell section="" enquiry={false}>
      <GuideHero destination={destination} crumbs={crumbs} />

      <MustVisit destination={destination} title={titles.mustVisit} />

      <ExploreWays name={name} ways={ways} title={titles.ways} />

      {popular.length ? (
        <section aria-labelledby="popular-title" className="flex flex-col gap-8 pt-14 md:pt-18">
          <Rail label={titles.tours} heading={{ id: "popular-title", title: titles.tours, action: seeAll(toursHref, "See all") }}>
            {popular.map((l) => (
              <div key={l.id} className={RAIL_ITEM}>
                <TourCard listing={l} sizes={RAIL_SIZES} />
              </div>
            ))}
          </Rail>
        </section>
      ) : null}

      <PlacesToVisit name={name} slug={destination.slug} attractions={topAttractions} themes={[]} title={titles.attractions} action={seeAll(destinationSectionPath(destination.slug, "attractions"), "See all")} />

      <ThingsToDo name={name} experiences={topThings} themes={[]} title={titles.things} action={seeAll(destinationSectionPath(destination.slug, "experiences"), "See all")} />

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

      {/* Itineraries and travel guides from the blog (16 Dec 2026). */}
      <DestinationPostRows destination={destination} page="overview" className="pt-14 md:pt-18" />

      <Handbook name={name} guides={destination.guides} title={titles.guides} />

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

      <HubReviews name={name} rating={stats.rating} reviewCount={stats.reviews} reviews={reviews} title={titles.reviews} />

      <FaqWithCallback title={titles.faqs} faqs={destination.faqs} callback={destination.callback} />

      <Nearby nearby={destination.nearby} title={titles.nearby} destinationsOnly />

      <WhyChoose why={destination.why} title={titles.why} />

      {tagGroups.length ? (
        <div className="wrap py-12 md:py-14">
          <TagGroups groups={tagGroups} title={titles.links} />
        </div>
      ) : null}

      <MoreExploreLinks sections={destination.moreLinks} />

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
