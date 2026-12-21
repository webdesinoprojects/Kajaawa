/**
 * Starting values for a new experience and for each item the editor can add.
 * Safe for the browser. Packages and price options get a short random id: the
 * booking picker uses ids internally, and visitors never see them.
 */
import type { Experience, ExperiencePackage, ItineraryDay, ItineraryStop, PackageHotel, PriceOption, Review } from "@/content/experiences/schema";

const shortId = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 8)}`;

export const newImage = () => ({ src: "", alt: "" });

export const newPriceOption = (): PriceOption => ({ id: shortId("opt"), label: "", guests: { min: 1, max: 1 }, price: 0 });

export const newStop = (): ItineraryStop => ({ title: "", kind: "visit", tags: [] });

export const newDay = (): ItineraryDay => ({ title: "", stops: [newStop()], attractions: [] });

export const newHotel = (): PackageHotel => ({ place: "", name: "", images: [], hotels: [], similar: true });

export const newPackage = (): ExperiencePackage => ({
  id: shortId("pkg"),
  name: "",
  chips: [],
  pricingMode: "group",
  childPricing: "adult",
  askGroupSize: true,
  maxTravellers: 15,
  onlineBooking: true,
  priceOptions: [newPriceOption()],
  itinerary: [newDay()],
  hotels: [],
});

export const newReview = (): Review => ({ name: "", date: new Date().toISOString().slice(0, 10), rating: 5, text: "" });

/** A new experience: the least the website needs, to be filled in before saving. */
export function blankExperience(): Experience {
  return {
    slug: "",
    title: "",
    seo: { title: "", description: "" },
    location: { name: "", region: "Meghalaya" },
    labels: [],
    destinations: [],
    themes: [],
    toursThemes: [],
    pages: ["things"],
    showOn: "things",
    categories: [],
    duration: { type: "day", label: "" },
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
    reviews: [],
    attractions: [],
    faqs: [],
    related: [],
    tagGroups: [],
  };
}
