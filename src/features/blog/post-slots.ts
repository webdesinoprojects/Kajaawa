import type { Slots } from "@/content/sections/placement";

/** The gaps for added sections under a blog post (30 Dec 2026): the article itself has its own editor, with tour cards. */
export const POST_SLOTS: Slots = { order: ["article", "tours"], rest: "article" };
