/**
 * Starting values for a new destination and for each item the editor can add.
 * Safe for the browser. Listings get a short random id (the website uses it as a
 * key; visitors never see it).
 */
import type { Destination, DestinationListing } from "@/content/destinations/schema";

const shortId = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 8)}`;

export const newImage = () => ({ src: "", alt: "" });
export const newTheme = () => ({ id: "", label: "" });

export const newListing = (): DestinationListing => ({
  id: shortId("tour"),
  title: "",
  summary: "",
  experience: "",
  images: [newImage()],
  days: 1,
  durationLabel: "",
  route: [],
  rating: { average: 0, count: 0 },
  price: { from: 0, unit: "per person" },
  categories: [],
  experienceThemes: [],
  rank: 100,
  popular: false,
});

export const newAttraction = (): Destination["attractions"][number] => ({
  name: "",
  slug: "",
  place: "",
  text: "",
  image: newImage(),
  images: [],
  stops: [],
  categories: [],
  themes: [],
});

export const newCab = (): Destination["cabs"][number] => ({ slug: "", image: newImage(), themes: [] });

export const newReview = (): Destination["reviews"][number] => ({ name: "", from: "", date: new Date().toISOString().slice(0, 10), rating: 5, tour: "", text: "" });

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const newTravelInfo = (): NonNullable<Destination["info"]> => ({
  bestTime: { summary: "", seasons: [{ name: "", months: "", text: "", verdict: "best" }] },
  reach: [{ mode: "air", title: "", text: "" }],
  weather: { note: "", months: MONTHS.map((month) => ({ month, high: 0, low: 0, rain: 0 })) },
});

export const newSectionPage = () => ({ intro: [] as string[], faqs: [] as { question: string; answer: string }[] });

/** A new destination: the least the website needs, to be filled in before saving. */
export function blankDestination(): Destination {
  return {
    slug: "",
    name: "",
    seo: { title: "", description: "" },
    hero: { tagline: "", intro: [], images: [newImage(), newImage(), newImage()] },
    categories: [newTheme()],
    experienceThemes: [],
    attractionThemes: [],
    cabThemes: [],
    listings: [newListing()],
    interlude: { title: "", text: "", cta: "" },
    attractions: [],
    cabs: [],
    reviews: [],
    guides: [],
    itineraries: [],
    quickFacts: [],
    facts: [],
    faqs: [],
    nearby: [],
    why: [],
    tagGroups: [],
  };
}
