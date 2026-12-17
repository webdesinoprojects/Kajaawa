/**
 * One-off switch-over to the three "Show on" ticks (16 Dec 2026). Before then a tour or an
 * experience chose one `showOn` (Tours page, Things to do page or both), the Attractions page's
 * tour rows took every item with the row's label, and every attraction could be in the
 * "Top attractions" row of the Tours and Things to do pages. From then on each one ticks
 * `pages`, and those rows take only items ticking that page (listing-pages.ts).
 *
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-show-on-pages.ts --dry-run
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-show-on-pages.ts
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-show-on-pages.ts --files
 *
 * So that every page looks as it did:
 * - a tour or experience gets the pages its `showOn` meant, plus the Attractions page when it is
 *   in one of that page's rows today on any destination it ticks: "Top … experiences" (on the
 *   Things to do page with that row's label), "Popular … tours" (the Top tours label) or
 *   "More … tours" (on the Tours page with that row's label). Drafts too, so they show as
 *   before once published. Only those gaining the Attractions page are written; the rest
 *   read their pages from `showOn`.
 * - every attraction ticks all three pages, and so does each destination's stored copy of its
 *   attractions (the admin's row counts read it).
 *
 * Without `--files` it changes this database (admin edits included), keeping each record's
 * "last saved"; then restart `npm run dev`. With `--files` it changes the repo files instead
 * (src/content/tours, experiences/data, attractions/data, destinations/data; the tour and
 * experience files keep their own layout), which a fresh
 * database is filled from. Anything that already has `pages` is left alone, so running it
 * again changes nothing.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

type Item = { kind: "tour" | "experience"; slug: string; content: Record<string, unknown> };
type Rows = { topThings: string; tours: string; attractionsTours: string };

const ALL_PAGES = ["tours", "things", "attractions"];

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const files = process.argv.includes("--files");
  const { pagesFromShowOn } = await import("@/content/destinations/listing-pages");
  const { defaultLabels, labelsSchema, sectionLabel, POPULAR, RECOMMENDED, TOP_RATED } = await import("@/content/labels/schema");
  const { SETTING_KEYS } = await import("@/content/settings/schema");
  const { getDb } = await import("@/server/db/prisma");
  const db = getDb();

  try {
    // The labels and each destination's row labels, as the website resolves them.
    let labels = defaultLabels.labels;
    if (!files) {
      const stored = await db.contentSetting.findUnique({ where: { key: SETTING_KEYS.labels }, select: { content: true } });
      const parsed = stored ? labelsSchema.safeParse(stored.content) : null;
      if (parsed?.success) labels = parsed.data.labels;
    }
    const rowsOf = (content: unknown): Rows => {
      const s = ((content as { sectionLabels?: Record<string, string> } | null)?.sectionLabels ?? {}) as Record<string, string | undefined>;
      return {
        topThings: sectionLabel(s.topThings ?? TOP_RATED, labels),
        tours: sectionLabel(s.tours ?? POPULAR, labels),
        attractionsTours: sectionLabel(s.attractionsTours ?? RECOMMENDED, labels),
      };
    };

    const destinationRows = new Map<string, Rows>();
    const items: Item[] = [];
    if (files) {
      for (const f of jsonFiles(path.join("src", "content", "destinations", "data"))) destinationRows.set(path.basename(f, ".json"), rowsOf(readJson(f)));
      for (const f of jsonFiles(path.join("src", "content", "tours"))) items.push({ kind: "tour", slug: path.basename(f, ".json"), content: readJson(f) });
      for (const f of jsonFiles(path.join("src", "content", "experiences", "data"))) items.push({ kind: "experience", slug: path.basename(f, ".json"), content: readJson(f) });
    } else {
      for (const d of await db.destination.findMany({ select: { slug: true, content: true } })) destinationRows.set(d.slug, rowsOf(d.content));
      for (const t of await db.tour.findMany({ select: { slug: true, content: true } })) items.push({ kind: "tour", slug: t.slug, content: t.content as Record<string, unknown> });
      for (const e of await db.experience.findMany({ select: { slug: true, content: true } })) items.push({ kind: "experience", slug: e.slug, content: e.content as Record<string, unknown> });
    }

    // Tours and experiences: which ones are in an Attractions page row today.
    let gained = 0;
    for (const item of items) {
      if (Array.isArray(item.content.pages)) continue;
      const pages = pagesFromShowOn(item.content.showOn, item.kind === "tour" ? "tours" : "things");
      const own = new Set(Array.isArray(item.content.labels) ? (item.content.labels as string[]) : []);
      const ticked = Array.isArray(item.content.destinations) ? (item.content.destinations as string[]) : [];
      const why = ticked.flatMap((slug) => {
        const rows = destinationRows.get(slug);
        if (!rows) return [];
        const found: string[] = [];
        if (pages.includes("things") && own.has(rows.topThings)) found.push(`${slug}: Top experiences`);
        if (own.has(rows.tours)) found.push(`${slug}: Popular tours`);
        if (pages.includes("tours") && own.has(rows.attractionsTours)) found.push(`${slug}: More tours`);
        return found;
      });
      if (!why.length) continue;
      gained++;
      const next = [...pages, "attractions"];
      console.log(`  ${item.kind} ${item.slug}: + Attractions page (${why.join(", ")})${dryRun ? " (dry run)" : ""}`);
      if (dryRun) continue;
      if (files) {
        const file = item.kind === "tour" ? path.join("src", "content", "tours", `${item.slug}.json`) : path.join("src", "content", "experiences", "data", `${item.slug}.json`);
        writeFileSync(file, withPagesLine(readFileSync(file, "utf8"), next));
      } else if (item.kind === "tour") {
        const row = await db.tour.findUniqueOrThrow({ where: { slug: item.slug }, select: { id: true, updatedAt: true } });
        await db.tour.update({ where: { id: row.id }, data: { content: { ...item.content, pages: next } as object, updatedAt: row.updatedAt } });
      } else {
        const row = await db.experience.findUniqueOrThrow({ where: { slug: item.slug }, select: { id: true, updatedAt: true } });
        await db.experience.update({ where: { id: row.id }, data: { content: { ...item.content, pages: next } as object, updatedAt: row.updatedAt } });
      }
    }
    console.log(`  ${gained} of ${items.length} tours and experiences gain the Attractions page; the rest keep the pages their "Show on" meant.`);

    // Attractions: every one on all three pages, and each destination's copy of them.
    let attractions = 0;
    if (files) {
      for (const f of jsonFiles(path.join("src", "content", "attractions", "data"))) {
        const data = readJson(f);
        if (Array.isArray(data.pages)) continue;
        attractions++;
        if (!dryRun) writeJson(f, { ...data, pages: ALL_PAGES });
      }
      for (const f of jsonFiles(path.join("src", "content", "destinations", "data"))) {
        const data = readJson(f);
        const list = Array.isArray(data.attractions) ? (data.attractions as Record<string, unknown>[]) : [];
        if (!list.some((a) => !Array.isArray(a.pages))) continue;
        if (!dryRun) writeJson(f, { ...data, attractions: list.map((a) => (Array.isArray(a.pages) ? a : { ...a, pages: ALL_PAGES })) });
        console.log(`  ${path.basename(f)}: its copy of the attractions ticks all three pages${dryRun ? " (dry run)" : ""}.`);
      }
    } else {
      for (const a of await db.attraction.findMany({ select: { id: true, content: true, updatedAt: true } })) {
        const content = a.content as Record<string, unknown>;
        if (Array.isArray(content.pages)) continue;
        attractions++;
        if (!dryRun) await db.attraction.update({ where: { id: a.id }, data: { content: { ...content, pages: ALL_PAGES } as object, updatedAt: a.updatedAt } });
      }
      for (const d of await db.destination.findMany({ select: { id: true, slug: true, content: true, updatedAt: true } })) {
        const content = d.content as Record<string, unknown>;
        const list = Array.isArray(content.attractions) ? (content.attractions as Record<string, unknown>[]) : [];
        if (!list.some((a) => !Array.isArray(a.pages))) continue;
        console.log(`  ${d.slug}: its copy of the attractions ticks all three pages${dryRun ? " (dry run)" : ""}.`);
        if (!dryRun) {
          const copy = list.map((a) => (Array.isArray(a.pages) ? a : { ...a, pages: ALL_PAGES }));
          await db.destination.update({ where: { id: d.id }, data: { content: { ...content, attractions: copy } as object, updatedAt: d.updatedAt } });
        }
      }
    }
    console.log(`  ${attractions} attractions tick all three pages${dryRun ? " (dry run)" : ""}.`);
  } finally {
    await db.$disconnect();
  }
}

const jsonFiles = (dir: string) =>
  readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => path.join(dir, f));
const readJson = (file: string) => JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
const writeJson = (file: string, data: unknown) => writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);

/** Adds `"pages": [...]` as a top-level line (before "showOn" if there is one), keeping the file's own layout. */
function withPagesLine(text: string, pages: string[]): string {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const line = `  "pages": ${JSON.stringify(pages).replaceAll(",", ", ")},${eol}`;
  const showOn = text.search(/^ {2}"showOn":/m);
  if (showOn >= 0) return text.slice(0, showOn) + line + text.slice(showOn);
  const open = text.indexOf(`{${eol}`);
  if (open < 0) throw new Error("Not a JSON object file.");
  return text.slice(0, open + 1 + eol.length) + line + text.slice(open + 1 + eol.length);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
