import type { Slots } from "@/content/sections/placement";
import type { HomeSettings } from "@/content/settings/schema";

/** The home page's gaps for added sections (30 Dec 2026), top to bottom: each is right after the section it is named for. */
export function homeSlots(rows: HomeSettings["pageRows"]): Slots {
  // A row added a moment ago has no id until it is saved, so no gap yet.
  const ids = rows.filter((r) => r.id).map((r) => `row-${r.id}`);
  return {
    order: ["icon-links", "top-destinations", "film", "about", "tours", "day", "find", ...ids, "reviews", "why", "cabs"],
    rest: ids.at(-1) ?? "find",
  };
}
