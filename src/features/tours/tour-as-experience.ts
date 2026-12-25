import type { Experience } from "@/content/experiences/schema";
import type { UnifiedTour } from "@/content/tours/unified-schema";

/**
 * A tour as the page's components read it (client decisions, 10 and 18 Dec 2026: tours and
 * experiences are one list and look the same at /tours/<slug>/). The tour is already in the
 * experience page's shape; this only adds what the page shows from its settings:
 * - the payment line: with an advance, "Book with a 30% advance" in the icon row and on each
 *   package that books online; paid in full, nothing (as experiences always showed);
 * - a photo when it has none, so the page never breaks.
 * Pure and free of server-only imports.
 */

/** "Book with a 30% advance", or null when the tour is paid in full. */
export function advanceLine(tour: Pick<UnifiedTour, "payment">): string | null {
  return tour.payment.mode === "advance" && tour.payment.percent ? `Book with a ${tour.payment.percent}% advance` : null;
}

export function tourAsExperience(source: UnifiedTour): Experience {
  // The tour's own "Book online" off: every package takes queries only (21 Dec 2026). The page
  // and the booking check both read packages from here, so both follow it.
  const tour = source.onlineBooking === false ? { ...source, packages: source.packages.map((p) => ({ ...p, onlineBooking: false })) } : source;
  const advance = advanceLine(tour);
  const online = tour.packages.some((p) => p.onlineBooking && p.priceOptions.some((o) => o.price > 0));
  return {
    slug: tour.slug,
    title: tour.title,
    seo: tour.seo,
    location: tour.location,
    categories: tour.categories,
    labels: tour.labels,
    destinations: tour.destinations,
    ...(tour.mainDestination ? { mainDestination: tour.mainDestination } : {}),
    // An experience's `themes` were the Things to do page's; `toursThemes` the Tours page's.
    themes: tour.thingsThemes,
    toursThemes: tour.themes,
    pages: tour.pages,
    showOn: tour.showOn,
    duration: tour.duration,
    rating: tour.rating,
    gallery: tour.gallery.length ? tour.gallery : [{ src: "/wp-content/uploads/2022/01/Dawki-River-5.jpg", alt: tour.title }],
    facts: [...tour.facts, ...(advance && online ? [{ icon: "pay-later" as const, title: advance, text: "" }] : [])],
    summary: tour.summary || tour.title,
    highlights: tour.highlights,
    description: tour.description,
    includes: tour.includes,
    excludes: tour.excludes,
    notSuitableFor: tour.notSuitableFor,
    importantInfo: tour.importantInfo,
    ...(tour.meetingPoint ? { meetingPoint: tour.meetingPoint } : {}),
    packages: tour.packages.map((p) => (advance && p.onlineBooking && !p.chips.includes(advance) ? { ...p, chips: [...p.chips, advance] } : p)),
    ...(tour.kidsAge ? { kidsAge: tour.kidsAge } : {}),
    // Filled by the page from Admin → Reviews (15 Dec 2026).
    reviews: [],
    attractions: tour.attractions,
    faqs: tour.faqs,
    related: tour.related,
    ...(tour.relatedTitle ? { relatedTitle: tour.relatedTitle } : {}),
    tagGroups: tour.tagGroups,
  };
}
