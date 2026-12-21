/**
 * Something an Attractions page row can pick (client decisions, 21 Dec 2026): a tour or experience
 * ("tour:<address>") or an attraction ("attraction:<address>"). Safe for the browser.
 */
export type RowChoice = {
  key: string;
  title: string;
  kind: "Tour" | "Experience" | "Tour & Experience" | "Attraction";
  /** The destinations it belongs to (their addresses). */
  destinations: string[];
};
