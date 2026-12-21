import { liveTitledGroups } from "@/features/links/server/live-links";
import type { Metadata } from "next";
import { hotelSlugsOf, stayHotels } from "@/features/hotels/server/hotels.read";
import { dayAttractionLinks } from "@/features/attractions/server/day-attractions.read";
import { notFound } from "next/navigation";
import { siteConfig } from "@/config/site";
import { experiencePath } from "@/content/experiences/slugs";
import { getShareImage } from "@/features/settings/server/settings.service";
import type { UnifiedTour } from "@/content/tours/unified-schema";
import { tourPath } from "@/content/tours/slugs";
import { breadcrumbLd, listingTrail } from "@/features/breadcrumbs/breadcrumbs";
import { relatedListings } from "@/features/destinations/server/destinations.service";
import { RAIL_ITEM, RAIL_SIZES } from "@/features/destinations/components/hub-stats";
import { TourCard } from "@/features/destinations/components/tour-card";
import { ExperiencePageView } from "@/features/experiences/components/experience-page-view";
import { getExperience, listLiveExperienceSlugs } from "@/features/experiences/server/experiences.service";
import { tourAsExperience } from "@/features/tours/tour-as-experience";
import { getTour, listLiveTourSlugs } from "@/features/tours/server/tours.service";
import { getPageReviews } from "@/features/reviews/server/reviews.service";
import type { Review } from "@/content/experiences/schema";
import { Rail } from "@/ui/rail";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";
import { pagePhotosLd } from "@/features/media/server/photo-ld";
import { sharePhoto } from "@/features/media/server/photo-text";
import { badgeOf } from "@/content/labels/schema";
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

/** Every published tour and experience is prerendered at build time; one published later renders on its first visit. */
export async function generateStaticParams() {
  const [tours, experiences] = await Promise.all([listLiveTourSlugs(), listLiveExperienceSlugs()]);
  return [...new Set([...tours, ...experiences])].map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/tours/[slug]">): Promise<Metadata> {
  const slug = (await params).slug;
  const tour = await getTour(slug);
  if (!tour) {
    // An experience: same address style, same page design.
    const experience = await getExperience(slug);
    if (!experience) return {};
    const path = experiencePath(experience.slug);
    const share = experience.seo.image ?? experience.gallery[0];
    return {
      title: experience.seo.title,
      description: experience.seo.description,
      alternates: { canonical: path },
      // Sample content until real experiences are published.
      robots: { index: false, follow: true },
      openGraph: {
        type: "website",
        url: path,
        siteName: siteConfig.name,
        title: experience.seo.title,
        description: experience.seo.description,
        ...(share && { images: [await sharePhoto(share.src, share.alt)] }),
        locale: "en_US",
      },
      twitter: { card: "summary_large_image" },
    };
  }
  // Link previews: the tour's share photo, else its first photo, else the site's
  // default (this openGraph replaces the layout's, so it must always name one).
  const share = tour.seo.image ?? tour.gallery[0];
  // Title and description are the live page's own (Yoast), word for word.
  return {
    title: tour.seo.title,
    description: tour.seo.description,
    alternates: { canonical: tourPath(tour.slug) },
    openGraph: {
      type: "article",
      url: tourPath(tour.slug),
      siteName: siteConfig.name,
      title: tour.seo.title,
      description: tour.seo.description,
      images: [share ? await sharePhoto(share.src, share.alt) : await getShareImage()],
      locale: "en_US",
    },
    twitter: { card: "summary_large_image" },
  };
}

/**
 * /tours/<slug>/ is a tour or an experience: both use the same page design (client decision,
 * 10 Dec 2026). The admin tags which is which; the visitor sees no difference in layout.
 */
export default async function TourPage({ params }: PageProps<"/tours/[slug]">) {
  const slug = (await params).slug;
  const tour = await getTour(slug);
  if (!tour) return <ExperienceVariant slug={slug} />;

  // Home > Destinations > <main destination> > Tours (15 Dec 2026).
  const crumbs = await listingTrail(tour);
  // Reviews come from Admin → Reviews (15 Dec 2026); a former experience's are still filed as an experience's.
  const reviews = await getPageReviews(tour.type, tour.slug);
  const experience = { ...tourAsExperience(tour), reviews };
  const enquiryTitle = tour.enquiry.formTitle || (tour.type === "experience" ? "Request to book" : "Send Enquiry");
  // The hotels its stays pick (Admin → Hotels, 16 Dec 2026), for their cards and pop-ups.
  const hotels = await stayHotels(experience.packages.flatMap((p) => hotelSlugsOf(p.hotels)));
  // "Attractions on this day" (16 Dec 2026): the picked ones with a live page.
  const attractions = await dayAttractionLinks(tour.attractions);
  // "You might also like": the picked tours (any type), as destination-page cards (18 Dec 2026).
  const related = await relatedListings(tour.related.filter((s) => s !== tour.slug));
  // Links to pages that aren't live are left out (17 Dec 2026).
  const tagGroups = await liveTitledGroups(tour.tagGroups);

  return (
    <PhotoTextScope data={[tour, related, hotels]}>
    <ExperiencePageView
      experience={experience}
      hotels={hotels}
      attractions={attractions}
      crumbs={crumbs}
      badge={badgeOf(tour.labels, await getLabels())}
      tagGroups={tagGroups}
      booking={{ advancePercent: tour.payment.mode === "advance" ? (tour.payment.percent ?? null) : null, noun: tour.type }}
      taxiLinks={tour.taxiLinks ?? tour.type === "tour"}
      enquiry={{
        title: enquiryTitle,
        context: {
          tourSlug: tour.slug,
          ...(tour.enquiry.adultsMax && { adultsMax: tour.enquiry.adultsMax }),
          ...(tour.enquiry.childrenMax && { childrenMax: tour.enquiry.childrenMax }),
        },
      }}
      related={related.length ? <RelatedRow title={tour.relatedTitle || "You might also like"} cards={related} /> : null}
      jsonLd={await structuredData(tour, crumbs, reviews)}
    />
    </PhotoTextScope>
  );
}

/** "You might also like": a small heading and the destination pages' cards (18 Dec 2026). */
function RelatedRow({ title, cards }: { title: string; cards: Awaited<ReturnType<typeof relatedListings>> }) {
  return (
    <section aria-labelledby="related-title" className="flex flex-col gap-10 bg-cloud py-12 md:py-16">
      <Rail label="Related tours and experiences" heading={{ id: "related-title", title }}>
        {cards.map((listing) => (
          <div key={listing.id} className={RAIL_ITEM}>
            <TourCard listing={listing} sizes={RAIL_SIZES} />
          </div>
        ))}
      </Rail>
    </section>
  );
}

async function ExperienceVariant({ slug }: { slug: string }) {
  const stored = await getExperience(slug);
  if (!stored) notFound();
  // Reviews come from Admin → Reviews (15 Dec 2026), not from the experience itself.
  const experience = { ...stored, reviews: await getPageReviews("experience", stored.slug) };
  // The hotels its stays pick (Admin → Hotels, 16 Dec 2026), for their cards and pop-ups.
  const hotels = await stayHotels(experience.packages.flatMap((p) => hotelSlugsOf(p.hotels)));
  // "Attractions on this day" (16 Dec 2026): the picked ones with a live page.
  const attractions = await dayAttractionLinks(experience.attractions);

  // "You might also like": the tours and experiences picked for it, as destination-page cards (18 Dec 2026).
  const related = await relatedListings(experience.related.filter((s) => s !== experience.slug));
  // Home > Destinations > <main destination> > Things to Do (15 Dec 2026).
  const crumbs = await listingTrail(experience);
  // Links to pages that aren't live are left out (17 Dec 2026).
  const tagGroups = await liveTitledGroups(experience.tagGroups);
  const url = `${siteConfig.url}${experiencePath(experience.slug)}`;
  const graph: object[] = [
    breadcrumbLd(crumbs, { label: experience.title, url }),
  ];
  const photos = await pagePhotosLd({ url, name: experience.seo.title, photos: experience.gallery });
  if (photos) graph.push(photos);
  if (experience.faqs.length) {
    graph.push({ "@type": "FAQPage", url, mainEntity: experience.faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })) });
  }

  return (
    <PhotoTextScope data={[experience, related, hotels]}>
    <ExperiencePageView
      experience={experience}
      hotels={hotels}
      attractions={attractions}
      crumbs={crumbs}
      badge={badgeOf(experience.labels, await getLabels())}
      tagGroups={tagGroups}
      enquiry={{ title: "Request to book" }}
      related={related.length ? <RelatedRow title={experience.relatedTitle || "You might also like"} cards={related} /> : null}
      jsonLd={{ "@context": "https://schema.org", "@graph": graph }}
    />
    </PhotoTextScope>
  );
}

/** Breadcrumb + FAQ data, as the live pages publish (Yoast), the trip, and the page's photos. */
async function structuredData(tour: UnifiedTour, crumbs: { label: string; href: string }[], reviews: Review[]) {
  const url = `${siteConfig.url}${tourPath(tour.slug)}`;
  const graph: object[] = [
    breadcrumbLd(crumbs, { label: tour.title, url }),
  ];
  graph.push(tripLd(tour, url, reviews));
  const photos = await pagePhotosLd({ url, name: tour.seo.title, photos: tour.gallery, about: `${url}#trip` });
  if (photos) graph.push(photos);
  if (tour.faqs.length) {
    graph.push({
      "@type": "FAQPage",
      url,
      mainEntity: tour.faqs.map((q) => ({ "@type": "Question", name: q.question, acceptedAnswer: { "@type": "Answer", text: q.answer } })),
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}

/**
 * The package itself: a TouristTrip, also typed Product so its price can show in
 * search results. The rating is the one at the top of the page: the average of the reviews
 * listed on it (client decision, 18 Dec 2026), sent with those reviews.
 */
function tripLd(tour: UnifiedTour, url: string, reviews: Review[]) {
  const prices = tour.packages.flatMap((p) => p.priceOptions.flatMap((o) => (o.price > 0 ? [o.price] : [])));
  const rating = tour.rating;
  return {
    "@type": ["Product", "TouristTrip"],
    "@id": `${url}#trip`,
    name: tour.title,
    description: tour.seo.description,
    url,
    image: tour.gallery.slice(0, 6).map((p) => new URL(p.src, siteConfig.url).href),
    brand: { "@type": "Brand", name: siteConfig.name },
    ...(tour.duration.label && { additionalProperty: { "@type": "PropertyValue", name: "Duration", value: tour.duration.label } }),
    ...(prices.length && {
      offers: {
        "@type": "AggregateOffer",
        priceCurrency: "INR",
        lowPrice: Math.min(...prices),
        highPrice: Math.max(...prices),
        offerCount: prices.length,
        availability: "https://schema.org/InStock",
        url,
      },
    }),
    // Same rule as the page: no stars until the tour has a shown review.
    ...(rating.count > 0 && {
      aggregateRating: {
        "@type": "AggregateRating",
        ratingValue: rating.average,
        reviewCount: rating.count,
        bestRating: 5,
      },
    }),
    ...(reviews.length && {
      review: reviews.map((r) => ({
        "@type": "Review",
        author: { "@type": "Person", name: r.name },
        ...(r.date && { datePublished: r.date }),
        reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5 },
        reviewBody: r.text,
      })),
    }),
  };
}
