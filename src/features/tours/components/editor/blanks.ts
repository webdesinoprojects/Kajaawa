/**
 * Starting values for a new tour and for each item the editor can add. Safe for the browser.
 * A new tour starts with the parts every tour on the site has (a price, inclusions,
 * the enquiry form); everything else is added as needed.
 */
import type { MainSection, Tour } from "@/content/tours/schema";

export const blankTour = (): Tour => ({
  slug: "",
  seo: { title: "", description: "", ogImage: null },
  title: "",
  duration: { label: "Duration", value: "" },
  gallery: [],
  main: [],
  price: { tiers: [newPriceTier()], onlineBooking: true },
  inclusions: { includedLabel: "Included", excludedLabel: "Excluded", included: [], excluded: [] },
  policies: [],
  faq: null,
  reviews: null,
  enquiry: { formTitle: "Package Query Form", adultsMax: 20, childrenMax: 15 },
  card: { image: null, includes: [] },
  related: null,
});

export const newImage = () => ({ src: "", alt: "" });
export function newPriceTier(): Tour["price"]["tiers"][number] {
  return { name: "Standard", amount: null, unit: "per person" };
}
export const newDay = () => ({ title: "", items: [] as string[], notes: [] as string[] });
export const newHotelTier = () => ({ name: "", stays: [] as { place: string; names: string }[] });
export const newStay = () => ({ place: "", names: "" });
export const newPolicy = () => ({ kind: "generic" as const, title: "", blocks: [] });
export const newFaq = () => ({ question: "", answer: [] });
export const newReview = () => ({ name: "", rating: 5, text: "" });

/** New page sections, one per kind. */
export const newSection = {
  includes: (): MainSection => ({ kind: "includes", title: "Package Includes", items: [] }),
  highlights: (): MainSection => ({ kind: "highlights", title: "Highlights", items: [] }),
  itinerary: (): MainSection => ({ kind: "itinerary", title: "Itinerary", days: [newDay()] }),
  hotels: (): MainSection => ({ kind: "hotels", title: "Hotels", tiers: [newHotelTier()] }),
  generic: (): MainSection => ({ kind: "generic", title: "", blocks: [] }),
};
