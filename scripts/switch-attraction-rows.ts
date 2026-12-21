/**
 * One-off (client decisions, 21 Dec 2026): a destination's Attractions page rows ("Top
 * experiences", "Popular tours", "More tours") are now picked by search on its Attractions page
 * tab (`attractionsPage.picks`), no longer made from the tours' "Attractions page" tick and each
 * row's label. This fills each row with exactly the cards it showed before, in the same order,
 * so the page doesn't change:
 * - Top experiences: the Things to do cards (in that page's order) that tick the Attractions page
 *   and carry the row's label, then those ticking only the Attractions page;
 * - Popular tours: the Tours page cards (its order), then the Things to do cards, then those
 *   ticking only the Attractions page, that tick it and carry the row's label;
 * - More tours: the Tours page cards, then the tours ticking only the Attractions page, that tick
 *   it and carry the row's label.
 *
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-attraction-rows.ts --dry-run
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-attraction-rows.ts
 *
 * Writes the database and the repo's destination JSON (src/content/destinations/data/<slug>.json).
 * A row already picked is left as it is; running it again changes nothing. Back the database up
 * first (scripts/backup-db.ps1).
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

type Card = { kind: "tour" | "experience"; slug: string; title: string; pages: string[]; labels: string[]; createdAt: string };
type Picks = { topThings?: string[]; popular?: string[]; moreTours?: string[] };

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const { getDb } = await import("@/server/db/prisma");
  const { destinationSchema } = await import("@/content/destinations/schema");
  const { unifiedTourSchema } = await import("@/content/tours/unified-schema");
  const { experienceSchema } = await import("@/content/experiences/schema");
  const { labelsSchema, defaultLabels, sectionLabel } = await import("@/content/labels/schema");
  const { SETTING_KEYS } = await import("@/content/settings/schema");
  const { arrange } = await import("@/features/destinations/arrange");
  const db = getDb();

  // The labels list as saved (Admin → Labels), read straight from the database.
  const storedLabels = await db.contentSetting.findUnique({ where: { key: SETTING_KEYS.labels }, select: { content: true } });
  const labels = storedLabels ? labelsSchema.parse(storedLabels.content).labels : defaultLabels.labels;

  const rows = await db.destination.findMany({ select: { id: true, slug: true, content: true }, orderBy: { slug: "asc" } });
  for (const row of rows) {
    const d = destinationSchema.parse({ ...(row.content as object), slug: row.slug });
    const where = { status: "published" as const, content: { path: ["destinations"], array_contains: [row.slug] } };
    const [tourRows, experienceRows] = await Promise.all([
      db.tour.findMany({ where, select: { slug: true, content: true, createdAt: true } }),
      db.experience.findMany({ where, select: { slug: true, content: true, createdAt: true } }),
    ]);
    const cards: Card[] = [];
    for (const r of tourRows) {
      const t = unifiedTourSchema.safeParse({ ...(r.content as object), slug: r.slug });
      if (t.success) cards.push({ kind: t.data.type, slug: r.slug, title: t.data.title, pages: t.data.pages, labels: t.data.labels, createdAt: r.createdAt.toISOString() });
    }
    const moved = new Set(tourRows.map((r) => r.slug));
    for (const r of experienceRows) {
      if (moved.has(r.slug)) continue;
      const e = experienceSchema.safeParse({ ...(r.content as object), slug: r.slug });
      if (e.success) cards.push({ kind: "experience", slug: r.slug, title: e.data.title, pages: e.data.pages, labels: e.data.labels, createdAt: r.createdAt.toISOString() });
    }
    const onTours = arrange(cards.filter((c) => c.pages.includes("tours")).map((c) => ({ ...c, key: c.slug })), d.tourOrder);
    const onThings = arrange(cards.filter((c) => c.pages.includes("things")).map((c) => ({ ...c, key: `${c.kind}:${c.slug}` })), d.thingOrder);
    const onlyAttractions = cards
      .filter((c) => !c.pages.includes("tours") && !c.pages.includes("things"))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const onPage = (c: Card) => c.pages.includes("attractions");
    const label = (id: string) => sectionLabel(id, labels);
    const keys = (list: Card[], labelId: string) => {
      const seen = new Set<string>();
      return list.filter((c) => onPage(c) && c.labels.includes(labelId) && !seen.has(c.slug) && seen.add(c.slug)).map((c) => ({ key: `tour:${c.slug}`, title: c.title }));
    };
    const s = d.sectionLabels;
    const found = {
      topThings: keys([...onThings, ...onlyAttractions.filter((c) => c.kind === "experience")], label(s.attractionsThings)),
      popular: keys([...onTours, ...onThings, ...onlyAttractions], label(s.attractionsPopular)),
      moreTours: keys([...onTours, ...onlyAttractions.filter((c) => c.kind === "tour")], label(s.attractionsTours)),
    };

    const apply = (content: Record<string, unknown>) => {
      const page = (content.attractionsPage ?? {}) as Record<string, unknown>;
      const picks = { ...((page.picks ?? {}) as Picks) };
      const added: (keyof typeof found)[] = [];
      for (const k of ["topThings", "popular", "moreTours"] as const) {
        if (picks[k]) continue;
        picks[k] = found[k].map((c) => c.key);
        added.push(k);
      }
      return { next: { ...content, attractionsPage: { ...page, picks } }, added };
    };

    const content = row.content as Record<string, unknown>;
    const fromDb = apply(content);
    if (!fromDb.added.length) console.log(`${row.slug}: rows already picked.`);
    else {
      const checked = destinationSchema.safeParse({ ...fromDb.next, slug: row.slug });
      if (!checked.success) throw new Error(`${row.slug} would fail the destination check: ${checked.error.message}`);
      console.log(`${row.slug}:`);
      for (const k of fromDb.added) console.log(`  ${k} (${found[k].length}): ${found[k].map((c) => c.title).join(" | ") || "none (row hidden)"}`);
      if (!dryRun) await db.destination.update({ where: { id: row.id }, data: { content: fromDb.next as object } });
    }

    const file = `src/content/destinations/data/${row.slug}.json`;
    if (existsSync(file)) {
      const json = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
      const fromFile = apply(json);
      if (!fromFile.added.length) console.log(`  ${file}: already picked.`);
      else {
        console.log(`  ${file}: ${fromFile.added.join(", ")} filled.`);
        if (!dryRun) writeFileSync(file, `${JSON.stringify(fromFile.next, null, 2)}\n`);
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
