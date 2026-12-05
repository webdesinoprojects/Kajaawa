/**
 * Copies the site content from the JSON files in src/content into PostgreSQL.
 * The JSON files are the source: run this once on any new database (yours for
 * testing, the client's at launch) and it gets exactly what the files hold.
 *
 *   npm run content:import                 every content type that lives in the database
 *   npm run content:import -- --dry-run    show what would change, change nothing
 *   npm run content:import -- --only experiences
 *
 * Safe to run again: records are matched by slug. A new slug is added (published),
 * a changed one is overwritten with the file's content, an unchanged one is left
 * alone. Overwriting replaces edits made in the admin, which is what we want while
 * the database is only for testing. A record's published/draft status is kept.
 * Records that are in the database but not in the files are listed, never deleted.
 *
 * Every file is checked with the same zod schema the website uses; one bad file
 * stops the import before anything is written.
 *
 * The website caches content for up to an hour. After importing into a database a
 * running site already uses, restart it (or wait) to see the changes.
 *
 * Reads DATABASE_URL from .env.local (or .env), like the app.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { isDeepStrictEqual, parseArgs } from "node:util";
import type { Db } from "@/server/db/prisma";

type Plan = { slug: string; title: string; location: string; content: Record<string, unknown> };
type Importer = { name: string; run: (db: Db, dryRun: boolean) => Promise<void> };

const IMPORTERS: Record<string, () => Promise<Importer>> = {
  experiences: experiencesImporter,
};

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { "dry-run": { type: "boolean", default: false }, only: { type: "string", multiple: true } },
  });
  for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

  const names = values.only?.length ? values.only : Object.keys(IMPORTERS);
  const unknown = names.filter((n) => !(n in IMPORTERS));
  if (unknown.length) throw new Error(`Unknown content type: ${unknown.join(", ")}. Known: ${Object.keys(IMPORTERS).join(", ")}.`);

  const { getDb } = await import("@/server/db/prisma");
  console.log(values["dry-run"] ? "Dry run: nothing will be written.\n" : "");
  console.log("Connecting to the database…");
  const db = getDb();
  try {
    for (const name of names) {
      const importer = await IMPORTERS[name]!();
      console.log(`\n${importer.name}`);
      await importer.run(db, values["dry-run"]);
    }
  } finally {
    await db.$disconnect();
  }
}

/** src/content/experiences/data/*.json → `experiences`. */
async function experiencesImporter(): Promise<Importer> {
  const { experienceSchema } = await import("@/content/experiences/schema");

  return {
    name: "Experiences",
    async run(db, dryRun) {
      // 1. Read and check every file first.
      const dir = path.join("src", "content", "experiences", "data");
      const plans: Plan[] = [];
      for (const file of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
        const parsed = experienceSchema.safeParse(JSON.parse(readFileSync(path.join(dir, file), "utf8")));
        if (!parsed.success) {
          const first = parsed.error.issues[0];
          throw new Error(`${file} fails the experience check at "${first?.path.join(".")}": ${first?.message}`);
        }
        if (`${parsed.data.slug}.json` !== file) throw new Error(`${file}: its slug is "${parsed.data.slug}"; the file name must match.`);
        const { slug, ...content } = parsed.data;
        plans.push({ slug, title: content.title, location: content.location?.name ?? "", content });
      }

      // 2. Compare with the database and write.
      const existing = new Map(
        (await db.experience.findMany({ select: { slug: true, content: true, title: true, location: true } })).map((d) => [d.slug, d]),
      );
      const counts = { added: 0, updated: 0, unchanged: 0 };
      for (const p of plans) {
        // Stored JSON comes back parsed (jsonb; key order doesn't matter to the comparison):
        // compare the file the same way.
        const fileContent = JSON.parse(JSON.stringify(p.content)) as Record<string, unknown>;
        const stored = existing.get(p.slug);
        // title / location are copies of the content, kept for the admin search.
        const columns = { title: p.title, location: p.location };
        if (!stored) {
          counts.added++;
          console.log(`  + ${p.slug}  (${p.title})`);
          if (!dryRun) await db.experience.create({ data: { slug: p.slug, status: "published", content: fileContent as object, ...columns } });
        } else if (!isDeepStrictEqual(stored.content, fileContent) || stored.title !== p.title || stored.location !== p.location) {
          counts.updated++;
          console.log(`  ~ ${p.slug}  (${p.title})`);
          if (!dryRun) {
            await db.experience.update({
              where: { slug: p.slug },
              data: { content: fileContent as object, ...columns, updatedById: null, updatedByName: null },
            });
          }
        } else {
          counts.unchanged++;
        }
      }
      const extra = [...existing.keys()].filter((slug) => !plans.some((p) => p.slug === slug));
      console.log(`  ${counts.added} added, ${counts.updated} updated, ${counts.unchanged} unchanged${dryRun ? " (dry run)" : ""}.`);
      if (extra.length) console.log(`  In the database but not in the files (left as they are): ${extra.join(", ")}`);
    },
  };
}

main().catch((error: unknown) => {
  console.error(`\nImport stopped: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
