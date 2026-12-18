/**
 * Switch-over to one tour list (client decisions, 18 Dec 2026; src/content/tours/unified-schema.ts).
 * Admin → Tours and Admin → Experiences become one "Tours": every tour and every experience is
 * stored in the `tours` table in the one-tour shape.
 *
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-one-tour-list.ts --dry-run
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-one-tour-list.ts --dry-run --files
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-one-tour-list.ts
 *
 * - Each tour is rewritten in the new shape (`tourToUnified`): its day plan copied into each
 *   package, the package ids kept (past bookings name them), a 30% advance, plain text with the
 *   formatted text kept aside.
 * - Each experience gets a row in `tours` with the same address, status, "last saved" and date
 *   added (`experienceToUnified`): paid in full, type "experience". It goes after the tours on
 *   the /tours/ list. Its row in `experiences` is kept, its content untouched, but set to draft,
 *   so the website (which still reads that table for anything not moved) never shows it twice.
 * - Before anything is written, every tour and experience row is saved to
 *   `.switch-backups/one-tour-list-<time>.json`, so the switch can be undone by hand.
 * - Staff with Experiences access (View or Edit) get Tours access at the same level, so nobody
 *   loses the former experiences (client decision, 18 Dec 2026).
 * - Anything already in the new shape is left alone, so running it again changes nothing, except
 *   after `npm run content:import`, which writes tours in the older shape and re-publishes the
 *   experiences' own rows: run this again right after every import (the older shape is read
 *   fine meanwhile, and those rows are set back to draft).
 *
 * `--dry-run` only checks: every record is converted and checked, and the problems listed.
 * `--files` reads the repo files (src/content/tours, src/content/experiences/data) instead of
 * this database; with `--dry-run` it is a check of those files. Writing the files comes with the
 * import script's switch (step 4), so `--files` without `--dry-run` is refused for now.
 *
 * Only run it without `--dry-run` together with the code that reads the new shape: until then the
 * admin and the website read `tours` in the older shape.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

type Source = { kind: "tour" | "experience"; slug: string; content: Record<string, unknown> };

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const files = process.argv.includes("--files");
  if (files && !dryRun) throw new Error("--files only checks for now (add --dry-run).");
  const { unifiedTourSchema } = await import("@/content/tours/unified-schema");
  const { getDb } = await import("@/server/db/prisma");
  const db = files ? null : getDb();

  try {
    const sources: Source[] = [];
    if (files) {
      for (const f of jsonFiles(path.join("src", "content", "tours"))) sources.push({ kind: "tour", slug: path.basename(f, ".json"), content: asImported(readJson(f)) });
      for (const f of jsonFiles(path.join("src", "content", "experiences", "data"))) sources.push({ kind: "experience", slug: path.basename(f, ".json"), content: readJson(f) });
    } else {
      for (const t of await db!.tour.findMany({ select: { slug: true, content: true } })) sources.push({ kind: "tour", slug: t.slug, content: t.content as Record<string, unknown> });
      for (const e of await db!.experience.findMany({ select: { slug: true, content: true } })) sources.push({ kind: "experience", slug: e.slug, content: e.content as Record<string, unknown> });
    }

    const tourSlugs = new Set(sources.filter((s) => s.kind === "tour").map((s) => s.slug));
    // Experiences already in the tour list whose own row is published again (a content import
    // re-publishes them): set back to draft below, so they are never shown twice.
    const republished = files
      ? []
      : (await db!.experience.findMany({ where: { status: "published", slug: { in: [...tourSlugs] } }, select: { id: true, slug: true, updatedAt: true } }));
    const counts = { tours: 0, experiences: 0, already: 0, failed: 0, formatted: 0, quote: 0, hourly: 0, day: 0, multi: 0 };
    const converted: { source: Source; content: Record<string, unknown>; title: string }[] = [];

    for (const source of sources) {
      if (source.kind === "experience" && tourSlugs.has(source.slug)) {
        // Already moved (or a tour has its address): the tour row wins.
        counts.already++;
        continue;
      }
      if (source.kind === "tour" && "type" in source.content) {
        counts.already++;
        continue;
      }
      const parsed = unifiedTourSchema.safeParse({ ...source.content, slug: source.slug });
      if (!parsed.success) {
        counts.failed++;
        console.log(`  ✗ ${source.kind} ${source.slug}:`);
        for (const issue of parsed.error.issues.slice(0, 5)) console.log(`      ${issue.path.join(".") || "(whole)"}: ${issue.message}`);
        continue;
      }
      const tour = parsed.data;
      counts[source.kind === "tour" ? "tours" : "experiences"]++;
      counts[tour.duration.type]++;
      if (tour.formatted) counts.formatted++;
      if (tour.packages.some((p) => p.id === "tier-quote")) counts.quote++;
      const content: Record<string, unknown> = { ...tour };
      delete content.slug;
      converted.push({ source, content, title: tour.title });
    }

    for (const e of republished) console.log(`  experience ${e.slug}: already in Tours, its old row is published again; set to draft${dryRun ? " (dry run)" : ""}.`);
    console.log(
      `  ${counts.tours} tours and ${counts.experiences} experiences convert (${counts.multi} multi-day, ${counts.day} one day, ${counts.hourly} a few hours);` +
        ` ${counts.formatted} keep formatted text aside; ${counts.quote} have no price (one "Custom quote" package);` +
        ` ${counts.already} already switched; ${counts.failed} fail the check.`,
    );
    if (dryRun || !db) {
      console.log("  Dry run: nothing written.");
      if (counts.failed) process.exitCode = 1;
      return;
    }
    if (counts.failed) throw new Error("Some records fail the check: nothing written. Fix them and run it again.");

    // A copy of every row first, to undo by hand if needed.
    const backup = path.join(".switch-backups", `one-tour-list-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
    mkdirSync(".switch-backups", { recursive: true });
    writeFileSync(backup, JSON.stringify({ tours: await db.tour.findMany(), experiences: await db.experience.findMany() }, null, 1));
    console.log(`  Backup: ${backup}`);

    // Experiences go after the tours on the /tours/ list, oldest first.
    let nextOrder = ((await db.tour.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? 0) + 1;
    for (const { source, content, title } of converted) {
      if (source.kind === "tour") {
        const row = await db.tour.findUniqueOrThrow({ where: { slug: source.slug }, select: { id: true, updatedAt: true } });
        await db.tour.update({ where: { id: row.id }, data: { content: content as object, title, updatedAt: row.updatedAt } });
        continue;
      }
      const e = await db.experience.findUniqueOrThrow({ where: { slug: source.slug } });
      await db.tour.create({
        data: {
          slug: e.slug,
          status: e.status,
          content: content as object,
          title,
          sortOrder: nextOrder++,
          updatedById: e.updatedById,
          updatedByName: e.updatedByName,
          createdAt: e.createdAt,
          updatedAt: e.updatedAt,
        },
      });
      // Its old row stays (content untouched) but off the website, so it isn't shown twice.
      await db.experience.update({ where: { id: e.id }, data: { status: "draft", updatedAt: e.updatedAt } });
      console.log(`  experience ${e.slug} → Tours (${e.status}); its old row set to draft.`);
    }
    // Staff who could open experiences can open them in Tours, at the same level (client decision,
    // 18 Dec 2026). Admins see everything already.
    for (const u of await db.adminUser.findMany({ where: { permissions: { hasSome: ["experiences:view", "experiences:edit"] } }, select: { id: true, name: true, permissions: true } })) {
      const next = new Set(u.permissions);
      if (next.has("experiences:view")) next.add("tours:view");
      if (next.has("experiences:edit")) next.add("tours:view").add("tours:edit");
      if (next.size === u.permissions.length) continue;
      await db.adminUser.update({ where: { id: u.id }, data: { permissions: [...next] } });
      console.log(`  ${u.name}: Tours access added (${[...next].filter((p) => p.startsWith("tours:")).join(", ")}).`);
    }
    for (const e of republished) await db.experience.update({ where: { id: e.id }, data: { status: "draft", updatedAt: e.updatedAt } });
    console.log("  Done. Restart `npm run dev`.");
  } finally {
    await db?.$disconnect();
  }
}

const jsonFiles = (dir: string) =>
  readdirSync(dir)
    .filter((f) => f.endsWith(".json") && f !== "index.json")
    .sort()
    .map((f) => path.join(dir, f));
const readJson = (file: string) => JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;

/**
 * A tour file as the import script stores it (scripts/import-content.ts, toursImporter): its
 * suggested tours by address, a card when the file has none. Enough for the check.
 */
function asImported(file: Record<string, unknown>): Record<string, unknown> {
  const { related, card, ...rest } = file as Record<string, unknown> & { related?: { title: string; items: { href: string }[] } | null };
  delete rest.url;
  const gallery = Array.isArray(rest.gallery) ? (rest.gallery as { src: string }[]) : [];
  return {
    ...rest,
    card: card ?? { image: gallery[0]?.src ?? null, includes: [] },
    related: related && { title: related.title, slugs: related.items.flatMap((i) => /^\/tours\/([a-z0-9-]+)\/$/.exec(i.href)?.[1] ?? []) },
  };
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
