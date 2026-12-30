/**
 * Starting values for a new tour (one list for tours and experiences, 18 Dec 2026). It starts
 * as a tour; picking another Type in the form moves the length and payment along (TypeSelect):
 * an experience is a few hours, paid in full; a tour several days, with an advance. Everything
 * can be changed afterwards. Safe for the browser.
 */
import { DEFAULT_ADVANCE_PERCENT, type TourType, type UnifiedTour } from "@/content/tours/unified-schema";
import { newImage, newPackage } from "@/features/experiences/components/editor/blanks";

export function blankTour(type: TourType): UnifiedTour {
  const experience = type === "experience";
  return {
    slug: "",
    type,
    title: "",
    seo: { title: "", description: "" },
    location: { name: "", region: "" },
    categories: [],
    labels: [],
    destinations: [],
    themes: [],
    thingsThemes: [],
    pages: experience ? ["things"] : ["tours"],
    showOn: experience ? "things" : "tours",
    duration: { type: experience ? "hourly" : "multi", label: "" },
    rating: { average: 0, count: 0, breakdown: [] },
    gallery: [newImage()],
    facts: [],
    summary: "",
    highlights: [],
    description: [],
    includes: [],
    excludes: [],
    notSuitableFor: [],
    importantInfo: [],
    packages: [newPackage()],
    payment: experience ? { mode: "full" } : { mode: "advance", percent: DEFAULT_ADVANCE_PERCENT },
    attractions: [],
    faqs: [],
    related: [],
    tagGroups: [],
    enquiry: { formTitle: "" },
    card: { includes: [] },
    added: [],
  };
}
