/**
 * One-off (client decision, 21 Dec 2026): a tour's Type decides where it is listed (Tour → the
 * Tours page, Experience → the Things to do page, Both → both); the "Show on" ticks are gone from
 * its editor. This lines the stored data up so nothing on the website moves:
 * - a tour listed on both pages becomes Type "Both" (`bothTypes`; its `type` stays, so its page
 *   wording and reviews stay);
 * - every tour's `pages` (and the older `showOn`) is set from its Type, without the old
 *   "Attractions page" tick (that page's rows are picked on the destination since 21 Dec 2026).
 * A tour whose pages don't fit its type any of these ways (e.g. a Tour listed only on Things to
 * do) is named and left as it is.
 *
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-type-pages.ts --dry-run
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-type-pages.ts
 *
 * Database only: the repo's tour files (src/content/tours/*.json) are the older shape the database
 * was first filled from. Running it again changes nothing. Back the database up first.
 */
import { existsSync } from "node:fs";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const { getDb } = await import("@/server/db/prisma");
  const { unifiedTourSchema, pagesForType } = await import("@/content/tours/unified-schema");
  const db = getDb();

  const rows = await db.tour.findMany({ select: { id: true, slug: true, title: true, content: true }, orderBy: { slug: "asc" } });
  let changed = 0;
  const skipped: string[] = [];
  const both: string[] = [];
  for (const row of rows) {
    const parsed = unifiedTourSchema.safeParse({ ...(row.content as object), slug: row.slug });
    if (!parsed.success) {
      skipped.push(`${row.title} (fails the tour check)`);
      continue;
    }
    const t = parsed.data;
    const listed = (["tours", "things"] as const).filter((p) => t.pages.includes(p));
    let bothTypes = t.bothTypes === true;
    if (listed.length === 2) bothTypes = true;
    else if (listed.length === 1 && !bothTypes && listed[0] !== pagesForType(t)[0]) {
      skipped.push(`${row.title} (Type ${t.type}, listed only on ${listed[0]})`);
      continue;
    }
    const pages = pagesForType({ type: t.type, bothTypes });
    const content = row.content as Record<string, unknown>;
    const next: Record<string, unknown> = { ...content, pages, showOn: pages.length === 2 ? "both" : pages[0] };
    if (bothTypes) next.bothTypes = true;
    else delete next.bothTypes;
    const same = JSON.stringify(content.pages) === JSON.stringify(next.pages) && content.showOn === next.showOn && content.bothTypes === next.bothTypes;
    if (same) continue;
    const checked = unifiedTourSchema.safeParse({ ...next, slug: row.slug });
    if (!checked.success) throw new Error(`${row.slug} would fail the tour check: ${checked.error.message}`);
    changed++;
    if (bothTypes && !t.bothTypes) both.push(row.title);
    if (!dryRun) await db.tour.update({ where: { id: row.id }, data: { content: next as object } });
  }
  console.log(`${rows.length} tours; ${changed} lined up with their Type.`);
  console.log(`Now Type "Both" (${both.length}): ${both.join(" | ") || "none"}`);
  console.log(`Left as they are (${skipped.length}): ${skipped.join(" | ") || "none"}`);
  console.log(dryRun ? "Dry run: nothing written." : "Done. Save any tour (or restart npm run dev) to refresh the website's copy.");
}

main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(error);
    process.exit(1);
  },
);
