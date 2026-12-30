import type { Slots } from "@/content/sections/placement";

/**
 * The gaps for added sections on the old-site pages (30 Dec 2026), top to bottom: above the content,
 * under the cab cards (taxi pages, whose cards open the content), after the content, after the links.
 * Between the content's headings they are blocks of the content itself. Company and legal pages have none.
 */
export const pageSlots = (taxi: boolean): Slots => (taxi ? TAXI : OTHER);
const TAXI: Slots = { order: ["hero", "cards", "content", "links"], rest: "content" };
const OTHER: Slots = { order: ["hero", "content", "links"], rest: "content" };
