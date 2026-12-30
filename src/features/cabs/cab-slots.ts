import type { Slots } from "@/content/sections/placement";

/**
 * The gaps for added sections on cab pages and /cars/ (30 Dec 2026), top to bottom, each right
 * after the section it is named for. Between the article's headings they are blocks of the article itself.
 */
export const CAB_PAGE_SLOTS: Slots = { order: ["hero", "fares", "article", "links", "reviews", "others"], rest: "article" };
export const CARS_PAGE_SLOTS: Slots = { order: ["hero", "locations", "fares", "article", "links"], rest: "article" };
