import type { Slots } from "@/content/sections/placement";

/** The gaps for added sections on an attraction's page (30 Dec 2026); "others" (after the other places) and "end" are after parts with no form section. */
export const ATTRACTION_SLOTS: Slots = { order: ["photos", "details", "visits", "others", "end"], rest: "end" };
