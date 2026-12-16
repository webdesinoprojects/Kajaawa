/**
 * One-off switch-over for a database saved before 15 Dec 2026, when tours and experiences
 * shared one theme list (`themes`) and each destination kept its own attraction themes.
 * From then on there are three lists, tours, experiences and attractions, in one
 * `content_settings` row (`themes.lists`, Admin → Themes).
 *
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-theme-lists.ts --dry-run
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-theme-lists.ts
 *
 * Works from what this database has now (admin edits included), not from the repo files:
 * - `themes.lists` is made from the starting lists (src/content/themes/schema.ts), with each
 *   theme's name and wording as the old list has them now; the attraction list is every
 *   destination's own attraction themes. Left alone if it already exists.
 * - every tour that shows on the Things to do page gets `thingsThemes`: its themes as they
 *   are now, "Culture & food" read as "Food & culture" (the merge), so that page keeps its
 *   chips;
 * - every experience's themes get the same merge;
 * - every other tour gets an empty `thingsThemes`, and every experience an empty
 *   `toursThemes` (its Tours page themes; none shows there yet), as a saved record would
 *   have them, so the import's comparison with the repo files stays quiet.
 * The old `themes` row and the destinations' own attraction lists are not touched (the live
 * site's older code reads them). Lists ticks that the new lists don't have, so nothing
 * disappears unnoticed. Running it again changes nothing. A fresh database needs none of
 * this: the import script writes the new lists and the tour files carry `thingsThemes`.
 */
import { existsSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const { getDb } = await import("@/server/db/prisma");
  const { SETTING_KEYS } = await import("@/content/settings/schema");
  const { defaultThemeLists, mergeExperienceThemes, themeListsSchema, themesSchema } = await import("@/content/themes/schema");
  const db = getDb();

  // 1. The three lists.
  const existing = await db.contentSetting.findUnique({ where: { key: SETTING_KEYS.themeLists }, select: { content: true } });
  let lists: ReturnType<typeof themeListsSchema.parse>;
  let newLists: object | null = null;
  if (existing) {
    lists = themeListsSchema.parse(existing.content);
    console.log("The three theme lists already exist: left as they are.");
  } else {
    const oldRow = await db.contentSetting.findUnique({ where: { key: SETTING_KEYS.themes }, select: { content: true } });
    const old = oldRow ? themesSchema.parse(oldRow.content).themes : [];
    const asNow = (t: { id: string; name: string }) => {
      const now = old.find((o) => o.id === t.id);
      return now ? { id: now.id, name: now.name, ...(now.wording && { wording: now.wording }) } : t;
    };
    const destinations = await db.destination.findMany({ select: { slug: true, content: true }, orderBy: { slug: "asc" } });
    const attractions: { id: string; name: string }[] = [];
    for (const d of destinations) {
      for (const t of ((d.content as { attractionThemes?: { id: string; label: string }[] }).attractionThemes ?? [])) {
        const same = attractions.find((a) => a.id === t.id);
        if (!same) attractions.push({ id: t.id, name: t.label });
        else if (same.name !== t.label) console.log(`  (attraction theme "${t.id}": "${same.name}" kept, ${d.slug} calls it "${t.label}")`);
      }
    }
    lists = themeListsSchema.parse({
      tours: defaultThemeLists.tours.map(asNow),
      experiences: defaultThemeLists.experiences.map(({ id, name }) => {
        const now = asNow({ id, name });
        return { id: now.id, name: now.name };
      }),
      attractions: attractions.length ? attractions : defaultThemeLists.attractions,
    });
    newLists = JSON.parse(JSON.stringify(lists)) as object;
  }

  // 2. Tours on the Things to do page: their experience themes. 3. Experiences: the merge.
  const tours = await db.tour.findMany({ select: { id: true, slug: true, content: true }, orderBy: { slug: "asc" } });
  const experiences = await db.experience.findMany({ select: { id: true, slug: true, content: true }, orderBy: { slug: "asc" } });
  type Content = Record<string, unknown> & { themes?: string[]; thingsThemes?: string[]; toursThemes?: string[]; showOn?: string };
  const tourUpdates: { id: string; slug: string; content: Content }[] = [];
  const experienceUpdates: { id: string; slug: string; content: Content }[] = [];
  for (const t of tours) {
    const c = t.content as Content;
    if (c.thingsThemes !== undefined) continue;
    const onThings = c.showOn === "things" || c.showOn === "both";
    tourUpdates.push({ id: t.id, slug: t.slug, content: { ...c, thingsThemes: onThings ? mergeExperienceThemes(c.themes ?? []) : [] } });
  }
  for (const e of experiences) {
    const c = e.content as Content;
    const merged = mergeExperienceThemes(c.themes ?? []);
    if (!isDeepStrictEqual(merged, c.themes ?? []) || c.toursThemes === undefined) {
      experienceUpdates.push({ id: e.id, slug: e.slug, content: { ...c, themes: merged, toursThemes: c.toursThemes ?? [] } });
    }
  }

  // Ticks the new lists don't have (they would lose their chip).
  const ids = (list: { id: string }[]) => new Set(list.map((t) => t.id));
  const tourIds = ids(lists.tours);
  const experienceIds = ids(lists.experiences);
  const attractionIds = ids(lists.attractions);
  const missing: string[] = [];
  for (const t of tours) {
    const c = (tourUpdates.find((u) => u.id === t.id)?.content ?? t.content) as Content;
    for (const id of c.themes ?? []) if (!tourIds.has(id)) missing.push(`tour ${t.slug}: "${id}" is not a tour theme`);
    if (c.showOn === "things" || c.showOn === "both") for (const id of c.thingsThemes ?? []) if (!experienceIds.has(id)) missing.push(`tour ${t.slug}: "${id}" is not an experience theme`);
  }
  for (const e of experiences) {
    const c = (experienceUpdates.find((u) => u.id === e.id)?.content ?? e.content) as Content;
    for (const id of c.themes ?? []) if (!experienceIds.has(id)) missing.push(`experience ${e.slug}: "${id}" is not an experience theme`);
  }
  const destinations = await db.destination.findMany({ select: { slug: true, content: true } });
  for (const d of destinations) {
    for (const a of ((d.content as { attractions?: { name: string; themes?: string[] }[] }).attractions ?? [])) {
      for (const id of a.themes ?? []) if (!attractionIds.has(id)) missing.push(`${d.slug} attraction "${a.name}": "${id}" is not an attraction theme`);
    }
  }

  if (newLists) {
    for (const kind of ["tours", "experiences", "attractions"] as const) {
      console.log(`${kind} (${lists[kind].length}): ${lists[kind].map((t) => t.name).join(", ")}`);
    }
  }
  const given = tourUpdates.filter((u) => u.content.thingsThemes!.length);
  console.log(`Tours given Things to do themes: ${given.length} (and ${tourUpdates.length - given.length} given an empty list)`);
  for (const u of given) console.log(`  ${u.slug} → ${u.content.thingsThemes!.join(", ")}`);
  console.log(`Experiences updated: ${experienceUpdates.length}`);
  for (const u of experienceUpdates) console.log(`  ${u.slug} → ${u.content.themes!.join(", ")}`);
  if (missing.length) {
    console.log(`Ticks not in the new lists (${missing.length}); their chips would go:`);
    for (const m of missing) console.log(`  ${m}`);
  } else console.log("Every tick is in its new list.");

  if (dryRun) {
    console.log("\nDry run: nothing written.");
    return;
  }
  if (!newLists && !tourUpdates.length && !experienceUpdates.length) {
    console.log("\nNothing to do.");
    return;
  }

  // All or nothing. A distant database needs more than the default 5 s.
  await db.$transaction(
    async (tx) => {
      if (newLists) await tx.contentSetting.create({ data: { key: SETTING_KEYS.themeLists, content: newLists } });
      for (const u of tourUpdates) await tx.tour.update({ where: { id: u.id }, data: { content: JSON.parse(JSON.stringify(u.content)) } });
      for (const u of experienceUpdates) await tx.experience.update({ where: { id: u.id }, data: { content: JSON.parse(JSON.stringify(u.content)) } });
    },
    { timeout: 60_000 },
  );
  console.log("\nDone. Restart `npm run dev` so its cache reads the new lists.");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
