import type { LinkablePage as SearchablePage } from "@/features/links/link-page.types";

/** The home page, /tours/ and site settings as the admin screens see them. Safe for the browser. */

export type AdminSetting<T> = {
  id: string;
  key: string;
  content: T;
  /** Send back on save; a save is refused if someone saved in between. */
  version: string;
  updatedAt: string;
  updatedBy: string | null;
};

/** A page the home page can link to. `title` and `image` fill a new card (decision 10.39). */
export type LinkablePage = { value: string; label: string; title: string; image: string | null };

/** A destination to pick as a photo card. */
export type DestinationChoice = { slug: string; name: string; draft: boolean; image: string | null };

export type HomeOptions = {
  /** Every tour (drafts marked). */
  tours: { value: string; label: string }[];
  /** Every page and cab page (drafts marked). */
  pages: LinkablePage[];
  /** Every page that ticks a home photo-card row, drafts too: for arranging each row. */
  rowPages: HomeRowTick[];
  /** Every live page a photo-card row can pick, for the page search (19 Dec 2026). */
  linkPages: SearchablePage[];
  /** Every destination (drafts marked), A–Z, for "Top destinations". */
  destinations: DestinationChoice[];
};

/** A page ticked into home rows (`home.rows`), as the Home page screen lists it. */
export type HomeRowTick = { id: string; path: string; title: string; draft: boolean; rows: string[]; createdAt: string; ownTitle: string | null; ownImage: string | null };
