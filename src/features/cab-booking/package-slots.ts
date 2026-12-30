import type { Slots } from "@/content/sections/placement";

/** The gaps for added sections on a taxi package's page (30 Dec 2026); "end" is after "More … packages", which has no form section. */
export const TAXI_PACKAGE_SLOTS: Slots = { order: ["photos", "prices", "about", "days", "included", "note", "reviews", "end"], rest: "end" };
