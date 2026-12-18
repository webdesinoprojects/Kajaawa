/**
 * A tour "You might also like" can pick (any type), with what the admin's search filters on
 * (client decisions, 18 Dec 2026). Safe for the browser.
 */
export type RelatedChoice = {
  slug: string;
  title: string;
  kind: "Tour" | "Experience";
  draft: boolean;
  /** Its length group ("A day or less", "2–3 days", "4 days or more"); null when unknown. */
  length: "day" | "short" | "long" | null;
  /** The destinations it ticks (their addresses). */
  destinations: string[];
  /** Its themes: on the Tours page and on the Things to do page (ids from Admin → Themes). */
  themes: string[];
};
