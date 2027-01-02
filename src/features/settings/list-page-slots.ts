import type { Slots } from "@/content/sections/placement";

/** The gaps for added sections on the list pages (30 Dec 2026). /tours/ is edited on its own screen… */
export const TOURS_LIST_SLOTS: Slots = { order: ["destinations", "all"], rest: "all" };
/** …/attractions/ and /things-to-do/ have the same places (1 Jan 2027), also on their own screens… */
export const DESTINATION_LIST_SLOTS: Slots = TOURS_LIST_SLOTS;
/** …/destinations/ and /taxi-packages/ in Site settings: above and below their list. */
export const LIST_PAGE_SLOTS: Slots = { order: ["top", "bottom"], rest: "bottom" };
