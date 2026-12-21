/**
 * One-off tidy of the three old-site taxi pages (client request, 20 Dec 2026):
 * /shillong-taxi/, /shillong-airport-taxi/ and /shillong-sightseeing-taxi/.
 *
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/tidy-taxi-pages.ts --dry-run
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/tidy-taxi-pages.ts
 *
 * Since 20 Dec 2026 the page hides the old site's leftovers (page-view.tsx, taxiBlocks); this
 * deletes them from the saved text, so Admin → Pages shows exactly what the page shows:
 * - the labels the page opens with ("Clean & Maintained Cars"…) move into the page's own
 *   Labels box (`badges`, database only: the repo's JSON keeps them as lines, and the import
 *   moves them the same way when the page is read);
 * - between them and the first heading: short lines ("Verified local drivers"), button lines
 *   ("Call Now ₹ Get Instant Fare"), lines of phrases split by " · ", and photos;
 * - a photo right after the old vehicle cards (the airport page's Shillong Airport photo);
 * - headings with nothing under them (the old site's empty "Refund Policy", "Cancellation Policy").
 * The reviews typed as lines are not touched. Running it again changes nothing.
 *
 * The live site reads the same database with older code, which knows no Labels box: run it
 * only after this code is deployed, and back the database up first (scripts/backup-db.ps1).
 * Restart `npm run dev` afterwards (its cache holds the old pages).
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

const PATHS = ["/shillong-taxi/", "/shillong-airport-taxi/", "/shillong-sightseeing-taxi/"];
const JSON_FILES: Record<string, string> = {
  "/shillong-taxi/": "src/content/pages/shillong-taxi.json",
  "/shillong-airport-taxi/": "src/content/pages/shillong-airport-taxi.json",
  "/shillong-sightseeing-taxi/": "src/content/pages/shillong-sightseeing-taxi.json",
};

type Run = { text?: string; href?: string; [k: string]: unknown };
type Block = { type: string; content?: Run[]; level?: number; src?: string; [k: string]: unknown };

const text = (b: Block | undefined) => (b?.content ?? []).map((r) => r.text ?? "").join("").replace(/\s+/g, " ").trim();
const isP = (b: Block | undefined) => b?.type === "p";
/** The old vehicle cards: `vehicles` in the database, `cards` without links in the JSON. */
const isVehicles = (b: Block | undefined) => b?.type === "vehicles" || (b?.type === "cards" && Array.isArray(b.items) && (b.items as { href?: unknown }[]).every((c) => !c.href));
/** A real paragraph: 12 words or more, not phrases split by " · ". */
const isRealText = (b: Block) => text(b).split(" ").length >= 12 && !text(b).includes(" · ");
/** Reviews typed as lines: text, "View Full Review", name, stars. */
const reviewAt = (blocks: Block[], j: number) =>
  [0, 1, 2, 3].every((k) => isP(blocks[j + k])) && /^view full review$/i.test(text(blocks[j + 1])) && /^★{1,5}$/.test(text(blocks[j + 3]));

type Removed = { what: string; text: string };

/** The blocks without the labels (`splitLabels` takes them off the top) and the leftovers. */
function tidy(blocks: Block[], splitLabels: (b: Block[]) => { labels: string[]; rest: Block[] }): { blocks: Block[]; labels: string[]; removed: Removed[] } {
  const removed: Removed[] = [];
  const { labels, rest } = splitLabels(blocks);
  // The old hero's leftovers: up to the first heading (an H1 title is not one) or the vehicle cards.
  const end = rest.findIndex((b) => (b.type === "heading" && (b.level ?? 2) >= 2) || isVehicles(b));
  const heroEnd = end < 0 ? rest.length : end;
  let out = rest.filter((b, i) => {
    if (i >= heroEnd || (b.type === "heading" && b.level === 1)) return true;
    const gone = b.type === "image" || (isP(b) && !isRealText(b));
    if (gone) removed.push({ what: b.type === "image" ? "photo" : "line", text: b.type === "image" ? String(b.src) : text(b) });
    return !gone;
  });
  // A photo right after the vehicle cards.
  out = out.filter((b, i) => {
    const gone = b.type === "image" && isVehicles(out[i - 1]);
    if (gone) removed.push({ what: "photo", text: String(b.src) });
    return !gone;
  });
  // Headings with nothing under them: the next block is a heading as big or bigger, the end, or
  // the reviews (their title line, then the reviews).
  for (let changed = true; changed; ) {
    changed = false;
    const next = out.filter((b, i) => {
      if (b.type !== "heading" || b.level === 1) return true;
      const after = out[i + 1];
      const empty = !after || (after.type === "heading" && (after.level ?? 2) <= (b.level ?? 2)) || (isP(after) && reviewAt(out, i + 2) && text(after).length <= 60);
      if (empty) removed.push({ what: "empty heading", text: String(b.text) });
      return !empty;
    });
    if (next.length !== out.length) {
      out = next;
      changed = true;
    }
  }
  return { blocks: out, labels, removed };
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const { getDb } = await import("@/server/db/prisma");
  const { pageSchema } = await import("@/content/pages/schema");
  const { splitBadges } = await import("@/content/pages/taxi-badges");
  const db = getDb();

  const report = (where: string, labels: string[], removed: Removed[]) => {
    console.log(`  ${where}:`);
    if (labels.length) console.log(`    labels → Labels box: ${labels.join(" | ")}`);
    for (const r of removed) console.log(`    remove ${r.what}: ${r.text.slice(0, 100)}`);
  };

  for (const path of PATHS) {
    console.log(path);
    const row = await db.page.findUnique({ where: { path }, select: { id: true, path: true, layout: true, category: true, content: true } });
    if (!row) console.log("  not in this database, skipped.");
    else {
      const content = row.content as Record<string, unknown> & { blocks: Block[]; badges?: unknown };
      const result = tidy(content.blocks, (blocks) => {
        if (content.badges) return { labels: [], rest: blocks };
        const split = splitBadges(blocks as never);
        return { labels: split.badges.map((b) => b.text), rest: split.blocks as Block[] };
      });
      const next = { ...content, blocks: result.blocks, ...(!content.badges && { badges: splitBadges(content.blocks as never).badges }) };
      if (isDeepStrictEqual(content, next)) console.log("  database: already tidy.");
      else {
        // The page must still pass the website's check before it is saved.
        const checked = pageSchema.safeParse({ ...next, path: row.path, layout: row.layout, category: row.category });
        if (!checked.success) throw new Error(`${path} would fail the page check: ${checked.error.message}`);
        report(`database (${content.blocks.length} blocks → ${result.blocks.length})`, result.labels, result.removed);
        if (!dryRun) await db.page.update({ where: { id: row.id }, data: { content: next as object } });
      }
    }

    const file = JSON_FILES[path]!;
    if (existsSync(file)) {
      const json = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown> & { blocks: Block[] };
      // The JSON keeps its labels as lines (its H1 title follows them).
      const labelCount = splitBadges(json.blocks as never).badges.length;
      const result = tidy(json.blocks.slice(labelCount), (rest) => ({ labels: [], rest }));
      const next = { ...json, blocks: [...json.blocks.slice(0, labelCount), ...result.blocks] };
      if (isDeepStrictEqual(json, next)) console.log(`  ${file}: already tidy.`);
      else {
        report(`${file} (${json.blocks.length} blocks → ${next.blocks.length})`, [], result.removed);
        if (!dryRun) writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`);
      }
    }
  }
  console.log(dryRun ? "Dry run: nothing written." : "Done. Restart npm run dev to see it.");
}

main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(error);
    process.exit(1);
  },
);
