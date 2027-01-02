import { badgeOf } from "@/content/labels/schema";
import type { Review } from "@/content/experiences/schema";
import { notAvailableMessage, type UnifiedTour } from "@/content/tours/unified-schema";
import { dayAttractionLinks } from "@/features/attractions/server/day-attractions.read";
import { listingTrail } from "@/features/breadcrumbs/breadcrumbs";
import { RAIL_ITEM, RAIL_SIZES } from "@/features/destinations/components/hub-stats";
import { TourCard } from "@/features/destinations/components/tour-card";
import { relatedListings } from "@/features/destinations/server/destinations.service";
import { ExperiencePageView } from "@/features/experiences/components/experience-page-view";
import { hotelSlugsOf, stayHotels } from "@/features/hotels/server/hotels.read";
import { liveTitledGroups } from "@/features/links/server/live-links";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";
import { getPageReviews } from "@/features/reviews/server/reviews.service";
import { getLabels } from "@/features/settings/server/settings.service";
import { Rail } from "@/ui/rail";
import { gapsOf } from "@/features/sections/components/added-sections";
import { packagesWithDates } from "./server/tours.service";
import { TOUR_SLOTS } from "./tour-slots";
import { tourAsExperience } from "./tour-as-experience";

/**
 * Everything on a tour's page, from the tour itself. Used by /tours/<slug>/ and by the admin's
 * live preview (24 Dec 2026), so the preview always looks like the real page.
 * `structuredData`: the data for Google; the preview has none.
 */
export async function TourPageContent({
  tour,
  structuredData,
}: {
  tour: UnifiedTour;
  structuredData?: (tour: UnifiedTour, crumbs: { label: string; href: string }[], reviews: Review[]) => Promise<object>;
}) {
  // Home > Destinations > <main destination> > Tours (15 Dec 2026).
  const crumbs = await listingTrail(tour);
  // Reviews come from Admin → Reviews (15 Dec 2026); a former experience's are still filed as an experience's.
  const reviews = await getPageReviews(tour.type, tour.slug);
  // A package with no dates filled in (Inventory) takes queries only.
  // One marked "Not available now" can't be booked at all.
  const closed = notAvailableMessage(tour);
  const open = closed ? [] : await packagesWithDates(tour.slug);
  const bookable = { ...tour, packages: tour.packages.map((p) => ({ ...p, onlineBooking: p.onlineBooking && open.includes(p.id) })) };
  const experience = { ...tourAsExperience(bookable), reviews };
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
      closed={closed}
      hotels={hotels}
      attractions={attractions}
      crumbs={crumbs}
      badge={badgeOf(tour.labels, await getLabels())}
      gap={gapsOf(tour.added, TOUR_SLOTS)}
      tagGroups={tagGroups}
      booking={{ advancePercent: tour.payment.mode === "advance" ? (tour.payment.percent ?? null) : null, noun: tour.type }}
      taxiLinks={tour.taxiLinks ?? tour.type === "tour"}
      enquiry={{
        title: enquiryTitle,
        context: { tourSlug: tour.slug },
      }}
      related={related.length ? <RelatedRow title={tour.relatedTitle || "You might also like"} cards={related} /> : null}
      jsonLd={structuredData ? await structuredData(tour, crumbs, reviews) : null}
    />
    </PhotoTextScope>
  );
}

/** "You might also like": a small heading and the destination pages' cards (18 Dec 2026). */
export function RelatedRow({ title, cards }: { title: string; cards: Awaited<ReturnType<typeof relatedListings>> }) {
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
