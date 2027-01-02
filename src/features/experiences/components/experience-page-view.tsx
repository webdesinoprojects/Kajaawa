import type { ReactNode } from "react";
import type { PublicHotel } from "@/features/hotels/hotel-card.types";
import type { DayAttraction } from "@/features/attractions/day-attraction.types";
import type { Experience } from "@/content/experiences/schema";
import { EnquiryDialog } from "@/features/enquiry/components/enquiry-dialog";
import { EnquirySection } from "@/features/enquiry/components/enquiry-section";
import { BookingDockButton } from "@/features/experiences/components/booking-dock-button";
import { ExperienceGallery } from "@/features/experiences/components/experience-gallery";
import { ExperienceHero } from "@/features/experiences/components/experience-hero";
import { ExperienceReviews } from "@/features/experiences/components/experience-reviews";
import { ExperienceFaq, GoodToKnow, Inclusions, KeyFacts, Overview } from "@/features/experiences/components/experience-sections";
import { PackagePicker, type BookingInfo } from "@/features/experiences/components/package-picker";
import { PriceTicket } from "@/features/experiences/components/price-ticket";
import { SectionNav, type SectionLink } from "@/features/experiences/components/section-nav";
import { SelectionSummary } from "@/features/experiences/components/selection-summary";
import { StickyTicket, TicketColumn } from "@/features/experiences/components/sticky-ticket";
import { TagGroups } from "@/features/experiences/components/tag-groups";
import { fromPrice } from "@/features/experiences/pricing";
import { gapsOf, IN_COLUMN } from "@/features/sections/components/added-sections";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { ClockIcon } from "@/ui/icons";
import { JsonLd } from "@/ui/json-ld";

/**
 * The page every tour and every experience uses (client decision, 10 Dec 2026: one design,
 * one address style, /tours/<slug>/). `booking` says how "Book now" takes payment (each tour's
 * own setting since 18 Dec 2026: in full or an advance) and what to call it.
 */
export function ExperiencePageView({
  experience,
  crumbs,
  related,
  tagGroups,
  booking,
  enquiry,
  jsonLd,
  badge,
  hotels,
  attractions,
  taxiLinks,
  closed = null,
  gap = gapsOf([], { order: [], rest: "" }),
}: {
  experience: Experience;
  /** The "Our Taxi Service" strip above the footer; unset = on a tour's page only. */
  taxiLinks?: boolean;
  /** The tour is marked "Not available now": what the page says instead of any booking button. */
  closed?: string | null;
  /** The sections staff added in each gap (30 Dec 2026). */
  gap?: ReturnType<typeof gapsOf>;
  crumbs: { label: string; href: string }[];
  /** The rail of similar tours / experiences under the page, already built. */
  related?: ReactNode;
  tagGroups: { title: string; links: { label: string; href: string }[] }[];
  booking?: BookingInfo;
  enquiry: { title: string; context?: { tourSlug: string } };
  /** null = none (the admin's live preview). */
  jsonLd: object | null;
  /** The first of its labels with a badge (Admin → Labels), shown on the title. */
  badge?: string;
  /** The hotels its packages' stays pick (Admin → Hotels), by slug. */
  hotels?: Record<string, PublicHotel>;
  /** The attractions its itinerary days pick whose pages are live, by slug ("Attractions on this day"). */
  attractions?: Record<string, DayAttraction>;
}) {
  const from = fromPrice(experience);
  return (
    // No header underline on a tour or experience page: only the /tours/ list underlines Tours (client request, 21 Dec 2026).
    <SiteShell section="" dockAction={<BookingDockButton from={from} closed={Boolean(closed)} />} enquiry={false} taxiLinks={taxiLinks ?? booking?.noun === "tour"}>
      {/* Title, photos and the icon row in the first screen (client requests, 24 and 25 Dec 2026): the photos take the height the others leave. */}
      <div className="md:flex md:max-h-[max(calc(100svh-5.5rem),34rem)] md:flex-col">
        <ExperienceHero experience={experience} crumbs={crumbs} badge={badge} />
        {closed ? (
          <div className="wrap w-full shrink-0 pt-3 pb-4 md:pt-1">
            <p role="status" className="flex items-start gap-3 rounded-xl bg-[#fdebd3] px-4 py-3 text-[0.98rem] font-medium text-[#9a4a06]">
              <ClockIcon className="mt-[0.2em] shrink-0 text-[1.1em]" />
              {closed}
            </p>
          </div>
        ) : null}
        <ExperienceGallery photos={experience.gallery} title={experience.title} />
        <KeyFacts facts={experience.facts} />
      </div>
      <SectionNav links={sectionLinks(experience)} />

      {/*
        Price ticket: desktop only (lg up), pinned in a right-hand column for the whole
        content (overview → FAQ). Once a package is picked the ticket shows it, with "Book now".
      */}
      <TicketColumn>
      <div className="relative">
        <StickyTicket>
          <PriceTicket from={from} packageCount={experience.packages.length} online={experience.packages.some((p) => p.onlineBooking)} closed={Boolean(closed)} />
        </StickyTicket>

        <div className="wrap py-10 md:py-14 lg:grid lg:grid-cols-12 lg:gap-10">
          <div className="min-w-0 lg:col-span-7">
            {gap("facts", `${IN_COLUMN} pb-10 md:pb-14`)}
            <Overview experience={experience} noun={booking?.noun ?? "experience"} />
            {gap("overview", `${IN_COLUMN} pt-10 md:pt-14`)}
          </div>
        </div>

        <PackagePicker experienceSlug={experience.slug} experienceTitle={experience.title} packages={experience.packages} kidsAge={experience.kidsAge} booking={booking} closed={Boolean(closed)} hotels={hotels} attractions={attractions} afterPackages={gap("packages", IN_COLUMN)} afterItinerary={gap("itinerary", IN_COLUMN)} />

        <div className="wrap py-12 md:py-16 lg:grid lg:grid-cols-12 lg:gap-10">
          <div className="flex min-w-0 flex-col gap-12 md:gap-16 lg:col-span-7">
            {gap("stays", IN_COLUMN)}
            <Inclusions includes={experience.includes} excludes={experience.excludes} />
            {gap("included", IN_COLUMN)}
            <GoodToKnow experience={experience} />
            {gap("know", IN_COLUMN)}
            <ExperienceReviews rating={experience.rating} reviews={experience.reviews} />
            {gap("reviews", IN_COLUMN)}
            <ExperienceFaq faqs={experience.faqs} />
            {gap("faqs", IN_COLUMN)}
          </div>
        </div>
      </div>
      </TicketColumn>

      {related}

      {tagGroups.length ? (
        <div className="wrap py-12 md:py-14">
          <TagGroups groups={tagGroups} />
        </div>
      ) : null}
      {gap("links", "py-12 md:py-14")}

      {/* The enquiry form opens as a popup from "Send query", "Request to book" and "Send Enquiry". */}
      <EnquiryDialog title={enquiry.title}>
        <EnquirySection title={enquiry.title} inDialog context={enquiry.context} summary={<SelectionSummary experienceTitle={experience.title} from={from} />} />
      </EnquiryDialog>

      {jsonLd ? <JsonLd data={jsonLd} /> : null}
    </SiteShell>
  );
}

/** Only sections this page actually has. */
function sectionLinks(e: Experience): SectionLink[] {
  const links: (SectionLink | false)[] = [
    { id: "overview", label: "Overview" },
    { id: "packages", label: "Packages" },
    { id: "itinerary", label: "Itinerary" },
    e.packages.some((p) => p.hotels.length > 0) && { id: "stays", label: "Stays" },
    (e.includes.length > 0 || e.excludes.length > 0) && { id: "included", label: "What’s included" },
    (e.importantInfo.length > 0 || e.notSuitableFor.length > 0 || Boolean(e.meetingPoint)) && { id: "know", label: "Good to know" },
    (e.reviews.length > 0 || e.rating.count > 0) && { id: "reviews", label: "Reviews" },
    e.faqs.length > 0 && { id: "faq", label: "FAQ" },
  ];
  return links.filter((l): l is SectionLink => Boolean(l));
}
