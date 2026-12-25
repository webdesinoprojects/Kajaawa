/**
 * Lets the live preview show a page that is still being filled in (client request, 25 Dec 2026: a
 * new taxi package had no preview until every required box was done). Required texts that are
 * still empty show as their name in brackets, "[Title]", and required photos as a stand-in. Only
 * for the preview: what is saved is still checked as before. Safe for the browser.
 */
const STAND_IN_PHOTO = "/wp-content/uploads/2022/01/Dawki-River-5.jpg";
const PHOTO_FIELDS = new Set(["src", "image", "cover", "gallery", "heroImage", "photo"]);

type Fields = Record<string, string>;

export function fillBlanks<T extends object>(data: T, check: (data: T) => Fields | null, nameOf: (key: string) => string): { data: T; problems: Fields | null } {
  const first = check(data);
  if (!first) return { data, problems: null };
  const shown = structuredClone(data);
  for (const key of Object.keys(first)) {
    const path = key.split(".");
    const last = path[path.length - 1]!;
    const holder = path.slice(0, -1).reduce<unknown>((at, part) => (at as Record<string, unknown> | undefined)?.[part], shown) as Record<string, unknown> | undefined;
    const now = holder?.[last];
    if (!holder || typeof now !== "string" || now.trim()) continue;
    // "gallery.0" is a photo of the gallery.
    const field = path.findLast((part) => !/^\d+$/.test(part)) ?? last;
    holder[last] = field === "href" ? "/" : PHOTO_FIELDS.has(field) ? STAND_IN_PHOTO : `[${nameOf(key).split(" › ").pop()}]`;
  }
  const left = check(shown);
  // Something a stand-in can't fix (a choice, a number): say it as the form does.
  return { data: shown, problems: left && Object.fromEntries(Object.entries(left).map(([key, message]) => [key, first[key] ?? message])) };
}
