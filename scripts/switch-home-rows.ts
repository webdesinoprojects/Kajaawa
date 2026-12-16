/**
 * One-off switch-over for a database saved before 15 Dec 2026, when the home page's
 * photo-card rows were typed cards (`pageRows[].cards`) plus three automatic guide rows
 * (`guideTitles`). From then on pages tick the rows they are in (`home` in a page's content)
 * and the home settings keep only each row's id, title and card order.
 *
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-home-rows.ts --dry-run
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-home-rows.ts
 *
 * Works from what this database has now (admin edits included), not from the repo files:
 * - every guide page (Tourism, Places to visit, Things to do), any status, ticks its guide
 *   row; that row's order is the pages' order now (sortOrder, then id);
 * - every page a typed card points at ticks that card's row, and keeps the card's title and
 *   photo where they differ from its own (src/content/settings/home-rows.ts);
 * - the home settings get the new rows; everything else in them stays as saved.
 * Writes only those two things. Run it once, then restart `npm run dev` (its cache holds the
 * old rows). Running it again changes nothing. A fresh database needs none of this: the import
 * script ticks the pages itself.
 */
import { existsSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const { getDb } = await import("@/server/db/prisma");
  const { homeSchema, SETTING_KEYS } = await import("@/content/settings/schema");
  const { GUIDE_ROWS, homeTicksFor } = await import("@/content/settings/home-rows");
  const { labelIdFrom } = await import("@/content/labels/schema");
  const db = getDb();

  const stored = await db.contentSetting.findUnique({ where: { key: SETTING_KEYS.home }, select: { content: true } });
  if (!stored) throw new Error("No home settings in this database. Run npm run content:import -- --only settings.");
  const old = stored.content as { pageRows?: { title: string; cards?: { title: string; href: string; image: string | null }[] }[]; guideTitles?: Record<string, string> };
  if (!old.guideTitles && old.pageRows?.every((r) => !r.cards)) {
    console.log("The home settings already use ticked rows. Nothing to do.");
    return;
  }

  const typedRows = (old.pageRows ?? []).map((r) => ({ id: labelIdFrom(r.title), title: r.title, cards: r.cards ?? [] }));
  const pages = await db.page.findMany({ select: { id: true, path: true, category: true, content: true, sortOrder: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] });

  // 1. Each page's ticks.
  const pageUpdates: { id: string; path: string; content: Record<string, unknown> }[] = [];
  for (const p of pages) {
    const content = p.content as Record<string, unknown> & { title?: string; hero?: { src?: string } | null; home?: unknown };
    const ticks = homeTicksFor({ path: p.path, category: p.category, title: content.title ?? "", heroSrc: content.hero?.src ?? null }, typedRows);
    if (ticks?.conflict) console.log(`  (${p.path}: two rows show it with different card titles or photos; the first is kept)`);
    const home = ticks ? JSON.parse(JSON.stringify(ticks.home)) : undefined;
    if (isDeepStrictEqual(content.home, home)) continue;
    const next = { ...content };
    if (home) next.home = home;
    else delete next.home;
    pageUpdates.push({ id: p.id, path: p.path, content: next });
  }

  // 2. The new rows: the guide rows first (as the page showed them), then the typed rows.
  const guideTitles = old.guideTitles ?? {};
  const titleKey: Record<string, string> = { tourism: "tourism", "places-to-visit": "placesToVisit", "things-to-do": "thingsToDo" };
  const pageRows = [
    ...GUIDE_ROWS.map((g) => ({ id: g.id, title: guideTitles[titleKey[g.id]!] ?? g.id, order: pages.filter((p) => p.category === g.category).map((p) => p.path) })),
    ...typedRows.map((r) => ({ id: r.id, title: r.title, order: r.cards.map((c) => c.href) })),
  ];
  const nextHome: Record<string, unknown> = { ...(stored.content as Record<string, unknown>), pageRows };
  delete nextHome.guideTitles;
  const checked = homeSchema.parse(nextHome);

  console.log(`Pages to tick: ${pageUpdates.length}`);
  for (const u of pageUpdates) console.log(`  ${u.path} → ${JSON.stringify(u.content.home)}`);
  console.log("Home rows:");
  for (const r of checked.pageRows) console.log(`  ${r.id}: "${r.title}" (${r.order.length} in its order)`);
  if (dryRun) {
    console.log("\nDry run: nothing written.");
    return;
  }

  // All or nothing. One write per page: a distant database needs more than the default 5 s.
  await db.$transaction(
    async (tx) => {
      for (const u of pageUpdates) await tx.page.update({ where: { id: u.id }, data: { content: u.content as object } });
      // Like the import script: a script's save names no admin.
      await tx.contentSetting.update({ where: { key: SETTING_KEYS.home }, data: { content: JSON.parse(JSON.stringify(checked)) as object, updatedById: null, updatedByName: null } });
    },
    { timeout: 120_000, maxWait: 15_000 },
  );
  console.log(`\nDone: ${pageUpdates.length} pages ticked, home rows saved. Restart npm run dev.`);
}

main()
  .catch((error: unknown) => {
    console.error(`\nStopped: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    const { getDb } = await import("@/server/db/prisma");
    await getDb().$disconnect();
  });
