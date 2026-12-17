/**
 * One-off pre-fill of "Attractions on this day" (client decisions, 16 Dec 2026). Since then tour
 * and experience itinerary days pick their attractions by hand, and an attraction's page lists
 * the ones that pick it (before, it matched its "Route stops" against tour routes). To start the
 * pages off, a day gets every attraction whose full name its text contains (title, lines,
 * notes; an experience day's stop titles and texts too), in the order the text names them,
 * after any it already picks. Case and line breaks don't matter; a name must stand as words
 * ("Umiam Lake", not inside a longer word).
 *
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-day-attractions.ts --dry-run
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-day-attractions.ts
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-day-attractions.ts --files
 *
 * Without `--files` it changes this database (drafts too; the attractions offered are this
 * database's, drafts too), keeping each record's "last saved", and also rebuilds each one's
 * list of every picked attraction (`attractions`); then restart `npm run dev`. With `--files`
 * it changes the repo's tour and experience files instead (the attractions offered are the
 * files in src/content/attractions/data), keeping their own layout; the import rebuilds the
 * list. Both print every day matched, and the places where only part of a name was found
 * (e.g. "Nohkalikai" without "Falls"), which are not attached: check those by hand. Running
 * it again adds nothing new.
 *
 * `--partial` (user's decision, 17 Dec 2026, after reviewing them) attaches those too: a day
 * naming the first word of a two-word name ("Nohkalikai", "Laitlum", "Umngot") or the first two
 * of a longer one ("Double Decker", "Krang Suri", "Seven Sisters") gets that attraction.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

type Attraction = { slug: string; name: string };
type Day = Record<string, unknown> & { attractions?: unknown };
type Match = { record: string; day: string; added: string[]; partial: string[] };

const TOURS_DIR = path.join("src", "content", "tours");
const EXPERIENCES_DIR = path.join("src", "content", "experiences", "data");
const ATTRACTIONS_DIR = path.join("src", "content", "attractions", "data");

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The name as whole words, any spacing, any case. */
const wordsPattern = (words: string) => new RegExp(`(?<![\\p{L}\\p{N}])${words.trim().split(/\s+/).map(escape).join("\\s+")}(?![\\p{L}\\p{N}])`, "iu");
/** The part that names it on its own: the first two words of a longer name, else the first ("Nohkalikai", "Seven Sisters"). */
const shortName = (name: string) => {
  const words = name.trim().split(/\s+/);
  return words.length > 2 ? words.slice(0, 2).join(" ") : words.length === 2 ? words[0]! : "";
};

/** A day's words: a tour day's title, lines and notes; an experience day's title and stops. */
function dayText(day: Day): string {
  const parts: unknown[] = [day.title, ...(Array.isArray(day.items) ? day.items : []), ...(Array.isArray(day.notes) ? day.notes : [])];
  for (const s of Array.isArray(day.stops) ? (day.stops as Record<string, unknown>[]) : []) parts.push(s?.title, s?.text);
  return parts.filter((p): p is string => typeof p === "string").join("\n");
}

/** What a day gets: the attractions named in full, in text order, not picked yet; and the ones named only in part. */
function matchDay(day: Day, attractions: readonly Attraction[], partialToo: boolean): { add: string[]; partial: string[] } {
  const text = dayText(day);
  const picked = new Set(Array.isArray(day.attractions) ? (day.attractions as string[]) : []);
  const found: { slug: string; at: number }[] = [];
  const partial: string[] = [];
  for (const a of attractions) {
    const full = wordsPattern(a.name).exec(text);
    if (full) {
      if (!picked.has(a.slug)) found.push({ slug: a.slug, at: full.index });
    } else if (shortName(a.name) && !picked.has(a.slug)) {
      const part = wordsPattern(shortName(a.name)).exec(text);
      if (part && partialToo) found.push({ slug: a.slug, at: part.index });
      else if (part) partial.push(a.name);
    }
  }
  return { add: found.sort((x, y) => x.at - y.at).map((f) => f.slug), partial };
}

/** A tour's days: in today's shape (`itinerary`), or the old site's (`main` → the itinerary section). */
function tourDays(content: Record<string, unknown>): { days: Day[]; path: (string | number)[] } {
  if (Array.isArray(content.itinerary)) return { days: content.itinerary as Day[], path: ["itinerary"] };
  const main = Array.isArray(content.main) ? (content.main as Record<string, unknown>[]) : [];
  const i = main.findIndex((s) => s?.kind === "itinerary");
  return i >= 0 && Array.isArray(main[i]!.days) ? { days: main[i]!.days as Day[], path: ["main", i, "days"] } : { days: [], path: [] };
}

/** Every day of a record, with its path in the JSON and a label for the report. */
function daysOf(kind: "tour" | "experience", content: Record<string, unknown>): { day: Day; path: (string | number)[]; label: string }[] {
  if (kind === "tour") {
    const { days, path: base } = tourDays(content);
    return days.map((day, i) => ({ day, path: [...base, i], label: typeof day.title === "string" && day.title.trim() ? day.title.trim() : `Day ${i + 1}` }));
  }
  const packages = Array.isArray(content.packages) ? (content.packages as Record<string, unknown>[]) : [];
  return packages.flatMap((p, pi) =>
    (Array.isArray(p.itinerary) ? (p.itinerary as Day[]) : []).map((day, di) => ({
      day,
      path: ["packages", pi, "itinerary", di],
      label: `${typeof p.name === "string" ? p.name : `Package ${pi + 1}`} → ${typeof day.title === "string" && day.title.trim() ? day.title.trim() : `Day ${di + 1}`}`,
    })),
  );
}

/** Adds the matches to a record's days (in place); returns what was found. */
function prefill(kind: "tour" | "experience", name: string, content: Record<string, unknown>, attractions: readonly Attraction[], partialToo: boolean) {
  const matches: Match[] = [];
  const changed: { path: (string | number)[]; list: string[]; had: boolean }[] = [];
  for (const { day, path: at, label } of daysOf(kind, content)) {
    const { add, partial } = matchDay(day, attractions, partialToo);
    if (!add.length && !partial.length) continue;
    matches.push({ record: name, day: label, added: add, partial });
    if (!add.length) continue;
    const had = Array.isArray(day.attractions);
    const list = [...(had ? (day.attractions as string[]) : []), ...add];
    day.attractions = list;
    changed.push({ path: at, list, had });
  }
  return { matches, changed };
}

// ─── Files: insert into the JSON text, keeping its layout ───────────────────────

type Node = { start: number; end: number; keys?: Map<string, { keyStart: number; value: Node }>; items?: Node[] };

/** A JSON value with where each part starts and ends in the text, so text can be inserted. */
function locate(text: string): Node {
  let i = 0;
  const ws = () => {
    while (/\s/.test(text[i] ?? "")) i++;
  };
  const str = () => {
    i++;
    while (text[i] !== '"') i += text[i] === "\\" ? 2 : 1;
    i++;
  };
  const value = (): Node => {
    ws();
    const start = i;
    const c = text[i];
    if (c === "{") {
      i++;
      const keys = new Map<string, { keyStart: number; value: Node }>();
      ws();
      if (text[i] === "}") return { start, end: ++i, keys };
      for (;;) {
        ws();
        const keyStart = i;
        str();
        const key = JSON.parse(text.slice(keyStart, i)) as string;
        ws();
        i++; // :
        keys.set(key, { keyStart, value: value() });
        ws();
        if (text[i++] === "}") return { start, end: i, keys };
      }
    }
    if (c === "[") {
      i++;
      const items: Node[] = [];
      ws();
      if (text[i] === "]") return { start, end: ++i, items };
      for (;;) {
        items.push(value());
        ws();
        if (text[i++] === "]") return { start, end: i, items };
      }
    }
    if (c === '"') {
      str();
      return { start, end: i };
    }
    while (i < text.length && !/[\s,\]}]/.test(text[i]!)) i++;
    return { start, end: i };
  };
  return value();
}

function nodeAt(root: Node, at: readonly (string | number)[]): Node {
  let n = root;
  for (const step of at) {
    const next = typeof step === "number" ? n.items?.[step] : n.keys?.get(step)?.value;
    if (!next) throw new Error(`Nothing at ${at.join(".")}.`);
    n = next;
  }
  return n;
}

/** The text with each changed day's `attractions` set: replaced if it has one, else added after its last field. */
function withDayAttractions(text: string, changed: readonly { path: (string | number)[]; list: string[]; had: boolean }[]): string {
  const root = locate(text);
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const edits = changed.map(({ path: at, list, had }) => {
    const day = nodeAt(root, at);
    const value = `[${list.map((s) => JSON.stringify(s)).join(", ")}]`;
    if (had) {
      const old = day.keys!.get("attractions")!.value;
      return { at: old.start, end: old.end, insert: value };
    }
    const fields = [...day.keys!.values()];
    const last = fields.at(-1)!;
    const lineStart = text.lastIndexOf("\n", last.keyStart) + 1;
    const indent = text.slice(lineStart, last.keyStart);
    // On one line ({ "title": "…", … }) the new field stays on that line.
    const sameLine = !text.slice(day.start, day.end).includes("\n");
    return { at: last.value.end, end: last.value.end, insert: sameLine ? `, "attractions": ${value}` : `,${eol}${indent}"attractions": ${value}` };
  });
  let out = text;
  for (const e of edits.sort((a, b) => b.at - a.at)) out = out.slice(0, e.at) + e.insert + out.slice(e.end);
  return out;
}

// ─── Main ───────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const files = process.argv.includes("--files");
  const partialToo = process.argv.includes("--partial");
  const note = dryRun ? " (dry run)" : "";
  const report: Match[] = [];
  let records = 0;
  let days = 0;

  if (files) {
    const attractions: Attraction[] = readdirSync(ATTRACTIONS_DIR)
      .filter((n) => n.endsWith(".json"))
      .map((n) => JSON.parse(readFileSync(path.join(ATTRACTIONS_DIR, n), "utf8")) as Attraction);
    const sources = [
      ...readdirSync(TOURS_DIR).filter((n) => n.endsWith(".json") && n !== "index.json").map((n) => ({ kind: "tour" as const, file: path.join(TOURS_DIR, n) })),
      ...readdirSync(EXPERIENCES_DIR).filter((n) => n.endsWith(".json")).map((n) => ({ kind: "experience" as const, file: path.join(EXPERIENCES_DIR, n) })),
    ];
    for (const { kind, file } of sources.sort((a, b) => a.file.localeCompare(b.file))) {
      const text = readFileSync(file, "utf8");
      const content = JSON.parse(text) as Record<string, unknown>;
      const { matches, changed } = prefill(kind, `${kind} ${path.basename(file, ".json")}`, content, attractions, partialToo);
      report.push(...matches);
      if (!changed.length) continue;
      records++;
      days += changed.length;
      if (dryRun) continue;
      const next = withDayAttractions(text, changed);
      // The file must read back exactly as the changed data.
      if (JSON.stringify(JSON.parse(next)) !== JSON.stringify(content)) throw new Error(`${file}: the edit did not land as planned.`);
      writeFileSync(file, next);
    }
  } else {
    const { getDb } = await import("@/server/db/prisma");
    const db = getDb();
    try {
      const attractions = (await db.attraction.findMany({ select: { slug: true, name: true }, orderBy: { slug: "asc" } })).map((a) => ({ slug: a.slug, name: a.name }));
      const select = { id: true, slug: true, status: true, content: true, updatedAt: true };
      const [tours, experiences] = await Promise.all([db.tour.findMany({ select, orderBy: { slug: "asc" } }), db.experience.findMany({ select, orderBy: { slug: "asc" } })]);
      for (const [kind, rows] of [["tour", tours], ["experience", experiences]] as const) {
        for (const r of rows) {
          const content = r.content as Record<string, unknown>;
          const { matches, changed } = prefill(kind, `${kind} ${r.slug}${r.status === "published" ? "" : " (draft)"}`, content, attractions, partialToo);
          report.push(...matches);
          if (!changed.length) continue;
          records++;
          days += changed.length;
          if (dryRun) continue;
          // Its list of every picked attraction, as the schema rebuilds it on every save.
          const all = [...new Set(daysOf(kind, content).flatMap(({ day }) => (Array.isArray(day.attractions) ? (day.attractions as string[]) : [])))];
          const data = { content: { ...content, attractions: all } as object, updatedAt: r.updatedAt };
          if (kind === "tour") await db.tour.update({ where: { id: r.id }, data });
          else await db.experience.update({ where: { id: r.id }, data });
        }
      }
    } finally {
      await db.$disconnect();
    }
  }

  for (const m of report) {
    const parts = [m.added.length ? `+ ${m.added.join(", ")}` : "", m.partial.length ? `only part of the name: ${m.partial.join(", ")} (not attached)` : ""].filter(Boolean);
    console.log(`  ${m.record} | ${m.day} | ${parts.join(" | ")}`);
  }
  console.log(`  ${days} days in ${records} ${files ? "files" : "records"} get attractions${note}.`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
