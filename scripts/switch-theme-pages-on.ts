/**
 * One-off (client decision, 21 Dec 2026): theme pages are no longer made automatically for every
 * theme; each has a "Give this theme its own page" switch in Admin → Destinations → Theme pages
 * (`ownPage` in the destination's `themePages` / `experienceThemePages`). The pages that existed
 * before stay: this switches on every tour and experience theme that has a page today (a
 * published tour or thing to do of that theme on the destination's Tours or Things to do page).
 * Themes that get their first tour later start switched off.
 *
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-theme-pages-on.ts --dry-run
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-theme-pages-on.ts
 *
 * Writes the database and the repo's destination JSON (src/content/destinations/data/<slug>.json),
 * so a later import keeps them on. A switch someone already set (on or off) is left as it is.
 * Running it again changes nothing. Back the database up first (scripts/backup-db.ps1).
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

type Pages = Record<string, Record<string, unknown>>;

/** `pages` with `ownPage: true` added for each id that has no switch yet; the ids switched on. */
function switchOn(pages: Pages | undefined, ids: string[]): { pages: Pages; added: string[] } {
  const next: Pages = { ...(pages ?? {}) };
  const added: string[] = [];
  for (const id of ids) {
    if (typeof next[id]?.ownPage === "boolean") continue;
    next[id] = { ...(next[id] ?? {}), ownPage: true };
    added.push(id);
  }
  return { pages: next, added };
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const { getDb } = await import("@/server/db/prisma");
  const { destinationSchema } = await import("@/content/destinations/schema");
  const { unifiedTourSchema } = await import("@/content/tours/unified-schema");
  const { experienceSchema } = await import("@/content/experiences/schema");
  const { themeListsSchema, defaultThemeLists } = await import("@/content/themes/schema");
  const { SETTING_KEYS } = await import("@/content/settings/schema");
  const db = getDb();

  // The theme lists as saved (Admin → Themes), read straight from the database: the site's cached
  // reader doesn't run outside the website.
  const stored = await db.contentSetting.findUnique({ where: { key: SETTING_KEYS.themeLists }, select: { content: true } });
  const lists = stored ? themeListsSchema.parse(stored.content) : defaultThemeLists;

  /**
   * The themes with a page today, as the site works them out (theme-pages.ts): tour themes of the
   * published tours on the destination's Tours page; Things to do themes of the published tours
   * and experiences on its Things to do page. Only themes still in Admin → Themes.
   */
  async function themesWithPages(slug: string) {
    const where = { status: "published" as const, content: { path: ["destinations"], array_contains: [slug] } };
    const [tours, experiences] = await Promise.all([
      db.tour.findMany({ where, select: { slug: true, content: true } }),
      db.experience.findMany({ where, select: { slug: true, content: true } }),
    ]);
    const tourIds = new Set<string>();
    const thingIds = new Set<string>();
    for (const r of tours) {
      const t = unifiedTourSchema.safeParse({ ...(r.content as object), slug: r.slug });
      if (!t.success) continue;
      if (t.data.pages.includes("tours")) t.data.themes.forEach((id) => tourIds.add(id));
      if (t.data.pages.includes("things")) t.data.thingsThemes.forEach((id) => thingIds.add(id));
    }
    const moved = new Set(tours.map((r) => r.slug));
    for (const r of experiences) {
      if (moved.has(r.slug)) continue;
      const e = experienceSchema.safeParse({ ...(r.content as object), slug: r.slug });
      if (e.success && e.data.pages.includes("things")) e.data.themes.forEach((id) => thingIds.add(id));
    }
    return {
      tours: lists.tours.filter((t) => tourIds.has(t.id)).map((t) => t.id),
      things: lists.experiences.filter((t) => thingIds.has(t.id)).map((t) => t.id),
    };
  }

  const rows = await db.destination.findMany({ select: { id: true, slug: true, content: true }, orderBy: { slug: "asc" } });
  for (const row of rows) {
    const found = await themesWithPages(row.slug);
    const tourThemes = found.tours.map((id) => ({ id }));
    const thingThemes = found.things.map((id) => ({ id }));
    const apply = (content: Record<string, unknown>) => {
      const tours = switchOn(content.themePages as Pages | undefined, tourThemes.map((t) => t.id));
      const things = switchOn(content.experienceThemePages as Pages | undefined, thingThemes.map((t) => t.id));
      return { next: { ...content, themePages: tours.pages, experienceThemePages: things.pages }, tours: tours.added, things: things.added };
    };

    const content = row.content as Record<string, unknown>;
    const db1 = apply(content);
    if (!db1.tours.length && !db1.things.length) console.log(`${row.slug}: already switched (${tourThemes.length} tour, ${thingThemes.length} experience theme pages).`);
    else {
      // The destination must still pass the website's check before it is saved.
      const checked = destinationSchema.safeParse({ ...db1.next, slug: row.slug });
      if (!checked.success) throw new Error(`${row.slug} would fail the destination check: ${checked.error.message}`);
      console.log(`${row.slug}: tour theme pages on: ${db1.tours.join(", ") || "none"} | experience theme pages on: ${db1.things.join(", ") || "none"}`);
      if (!dryRun) await db.destination.update({ where: { id: row.id }, data: { content: db1.next as object } });
    }

    const file = `src/content/destinations/data/${row.slug}.json`;
    if (existsSync(file)) {
      const json = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
      const fromFile = apply(json);
      if (!fromFile.tours.length && !fromFile.things.length) console.log(`  ${file}: already switched.`);
      else {
        console.log(`  ${file}: ${fromFile.tours.length} tour + ${fromFile.things.length} experience theme pages on.`);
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
