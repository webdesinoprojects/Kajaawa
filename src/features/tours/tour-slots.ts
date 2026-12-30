import type { Slots } from "@/content/sections/placement";

/** The gaps for added sections on a tour's page (30 Dec 2026): each is after the form section it is named for. Never inside the package picker's own steps. */
export const TOUR_SLOTS: Slots = { order: ["facts", "overview", "packages", "itinerary", "stays", "included", "know", "reviews", "faqs", "links"], rest: "links" };
