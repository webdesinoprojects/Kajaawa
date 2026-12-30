/**
 * Starting values for a new destination and for each item the editor can add.
 * Safe for the browser.
 */
import { blankAttractionsPage, blankCabsPage, blankSubPage, type DestinationData as Destination } from "@/content/destinations/schema";

export const newImage = () => ({ src: "", alt: "" });

export const newAttraction = (): Destination["attractions"][number] => ({
  labels: [],
  pages: ["attractions"],
  name: "",
  slug: "",
  place: "",
  text: "",
  image: newImage(),
  images: [],
  stops: [],
  themes: [],
});

export const newCab = (): Destination["cabs"][number] => ({ slug: "", themes: [] });

export const newReview = (): Destination["reviews"][number] => ({ name: "", from: "", date: new Date().toISOString().slice(0, 10), rating: 5, tour: "", text: "" });

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const newTravelInfo = (): NonNullable<Destination["info"]> => ({
  bestTime: { summary: "", seasons: [{ name: "", months: "", text: "", verdict: "best" }] },
  reach: [{ mode: "air", title: "", text: "" }],
  weather: { note: "", months: MONTHS.map((month) => ({ month, high: 0, low: 0, rain: 0 })) },
});


/** A new destination: the least the website needs, to be filled in before saving. */
export function blankDestination(): Destination {
  return {
    slug: "",
    name: "",
    seo: { title: "", description: "" },
    hero: { tagline: "", intro: [], images: [newImage(), newImage(), newImage()] },
    attractionThemes: [],
    cabThemes: [],
    interlude: { title: "", text: "", cta: "" },
    toursPage: blankSubPage(),
    themePages: {},
    experienceThemePages: {},
    attractionThemePages: {},
    thingsPage: blankSubPage(),
    attractionsPage: blankAttractionsPage(),
    cabsPage: blankCabsPage(),
    cabOrder: [],
    tourOrder: [],
    thingOrder: [],
    attractionOrder: [],
    postRows: { overview: { itineraries: [], guides: [] }, tours: { itineraries: [], guides: [] }, experiences: { itineraries: [], guides: [] }, attractions: { itineraries: [], guides: [] } },
    attractions: [],
    cabs: [],
    places: [],
    reviews: [],
    guides: [],
    itineraries: [],
    quickFacts: [],
    statementImages: [],
    sectionLabels: { tours: "popular", attractions: "popular", things: "recommended", recommended: "recommended", topThings: "top-rated", recommendedThings: "recommended", toursAttractions: "popular", thingsAttractions: "popular", attractionsTours: "recommended", toursPopular: "popular", toursThings: "top-rated", thingsTours: "popular", attractionsThings: "top-rated", attractionsPopular: "popular" },
    headings: {},
    facts: [],
    faqs: [],
    nearby: [],
    why: [],
    tagGroups: [],
    moreLinks: [],
    added: [],
  };
}
