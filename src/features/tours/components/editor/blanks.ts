/**
 * Starting values for a new tour and for each item the editor can add. Safe for the browser.
 * A new tour starts with the parts every tour on the site has (a package, inclusions,
 * the enquiry form); everything else is added as needed.
 */
import type { Tour } from "@/content/tours/schema";

export const blankTour = (): Tour => ({
  slug: "",
  seo: { title: "", description: "", ogImage: null },
  title: "",
  labels: [],
  destinations: [],
  themes: [],
  thingsThemes: [],
  pages: ["tours"],
  showOn: "tours",
  duration: { label: "Duration", value: "" },
  gallery: [],
  highlights: [],
  overview: [],
  itinerary: [],
  attractions: [],
  price: { tiers: [newPriceTier()], onlineBooking: true },
  inclusions: { included: [], excluded: [] },
  goodToKnow: [],
  faq: null,
  reviews: null,
  enquiry: { formTitle: "Package Query Form", adultsMax: 20, childrenMax: 15 },
  card: { image: null, includes: [] },
  related: null,
});

export const newImage = () => ({ src: "", alt: "" });
export function newPriceTier(): Tour["price"]["tiers"][number] {
  return { name: "Standard", amount: null, unit: "per person", stays: [] };
}
export const newDay = () => ({ title: "", items: [] as string[], notes: [] as string[] });
export const newStay = () => ({ place: "", names: "", hotels: [] as string[], similar: true });
export const newGoodToKnow = () => ({ kind: "generic" as const, title: "", blocks: [] });
export const newFaq = () => ({ question: "", answer: [] });
export const newReview = () => ({ name: "", rating: 5, text: "" });
