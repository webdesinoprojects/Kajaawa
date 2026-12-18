/**
 * Starting values for a new tour (one list for tours and experiences, 18 Dec 2026). The type
 * picked on "Add" sets where it starts showing and its length (client decision): an experience
 * on the Things to do page, a few hours; a tour on the Tours page, several days. Everything can
 * be changed afterwards. Safe for the browser.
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
    enquiry: { formTitle: "", adultsMax: null, childrenMax: null },
    card: { includes: [] },
  };
}
