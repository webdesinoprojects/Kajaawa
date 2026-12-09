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

export type HomeOptions = {
  /** Every tour (drafts marked). */
  tours: { value: string; label: string }[];
  /** Every page and cab page (drafts marked). */
  pages: LinkablePage[];
};
