/**
 * The section titles on a destination's main page. Each one can be rewritten in the
 * admin (`headings` in the destination's data); a title left empty shows the standard
 * one below, written with the destination's name. Only the main page uses these: the
 * same sections on the Tours, Things to do, Attractions and Cabs pages keep their
 * standard titles.
 */
export const HEADING_KEYS = ["mustVisit", "ways", "tours", "attractions", "things", "facts", "info", "guides", "cabs", "reviews", "faqs", "nearby", "why", "links"] as const;

export type HeadingKey = (typeof HEADING_KEYS)[number];

/** The standard titles, used when the admin leaves one empty. */
export function defaultHeadings(name: string): Record<HeadingKey, string> {
  return {
    mustVisit: `What makes ${name} a must-visit destination?`,
    ways: `Explore ${name} your way`,
    tours: `Top ${name} tours`,
    attractions: `Top attractions in ${name}`,
    things: `Top things to do in ${name}`,
    facts: `Tips and interesting facts about ${name}`,
    info: "Essential travel information",
    guides: `${name} handbook`,
    cabs: `Cabs in ${name}`,
    reviews: `What travellers say about ${name}`,
    faqs: `Questions about ${name}`,
    nearby: "Popular related destinations",
    why: "Planned by people who live here",
    links: `Explore ${name}`,
  };
}

/**
 * The three rows that follow a label (Admin → Labels): their section, the label each
 * starts with (its standard title below), and what the row holds.
 */
export type LabelRow = "tours" | "attractions" | "things";
export const ROW_START: Record<LabelRow, string> = { tours: "popular", attractions: "popular", things: "recommended" };
const ROW_NOUN: Record<LabelRow, { word: RegExp; plural: string }> = {
  tours: { word: /tour/i, plural: "tours" },
  attractions: { word: /attraction|place|sight/i, plural: "attractions" },
  things: { word: /thing|experience|activit/i, plural: "things to do" },
};

/** A label as a row title needs it. */
export type RowLabel = { id: string; name: string };

/**
 * A row's title when no title is typed: the standard one while the row shows the label
 * it starts with; otherwise it follows the label: “New tours in Meghalaya”, “Honeymoon
 * tours in Meghalaya” (the noun is added unless the label's name already holds it).
 */
export function rowTitle(row: LabelRow, destination: string, label: RowLabel | undefined, standard: string, start: string = ROW_START[row]): string {
  const name = label?.name.trim();
  if (!label || !name || label.id === start) return standard;
  const noun = ROW_NOUN[row];
  return `${noun.word.test(name) ? name : `${name} ${noun.plural}`} in ${destination}`;
}

/**
 * The main page's titles: the admin's own where written, else the standard ones. The
 * three label rows (`rows`: the label each shows) are titled after their label.
 */
export function headingsFor(
  name: string,
  own: Partial<Record<HeadingKey, string>> | undefined,
  rows?: Partial<Record<LabelRow, RowLabel | undefined>>,
): Record<HeadingKey, string> {
  const titles = defaultHeadings(name);
  for (const row of Object.keys(ROW_START) as LabelRow[]) titles[row] = rowTitle(row, name, rows?.[row], titles[row]);
  for (const key of HEADING_KEYS) {
    const text = own?.[key]?.trim();
    if (text) titles[key] = text;
  }
  return titles;
}
