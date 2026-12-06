/**
 * Copies the site content from the JSON files in src/content into PostgreSQL.
 * The JSON files are the source: run this once on any new database (yours for
 * testing, the client's at launch) and it gets exactly what the files hold.
 *
 *   npm run content:import                 every content type that lives in the database
 *   npm run content:import -- --dry-run    show what would change, change nothing
 *   npm run content:import -- --only experiences
 *   npm run content:import -- --only destinations
 *   npm run content:import -- --only tours
 *
 * Safe to run again: records are matched by slug. A new slug is added (published),
 * a changed one is overwritten with the file's content, an unchanged one is left
 * alone. Overwriting replaces edits made in the admin, which is what we want while
 * the database is only for testing. A record's published/draft status is kept.
 * Records that are in the database but not in the files are listed, never deleted.
 *
 * Every file is checked with the same zod schema the website uses; one bad file
 * stops the import before anything is written. Destinations are also checked for
 * links to pages that don't exist (an experience, a cab page). Experiences are
 * imported first, so a destination can point at one added in the same run. Tours
 * are checked for suggested tours that don't exist.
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
  destinations: destinationsImporter,
  tours: toursImporter,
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

/** src/content/destinations/data/*.json → `destinations` (attractions stay inside each destination). */
async function destinationsImporter(): Promise<Importer> {
  const { destinationSchema } = await import("@/content/destinations/schema");
  const { experienceSchema } = await import("@/content/experiences/schema");
  const { listCabSlugs } = await import("@/content/cabs");
  const { checkDestinationReferences } = await import("@/features/destinations/server/destination-references");

  return {
    name: "Destinations",
    async run(db, dryRun) {
      // Pages a destination may link to: experiences in the database or in the files
      // (so a dry run on an empty database still passes), and the /cars/ pages.
      const expDir = path.join("src", "content", "experiences", "data");
      const fileExperiences = readdirSync(expDir)
        .filter((f) => f.endsWith(".json"))
        .map((f) => experienceSchema.parse(JSON.parse(readFileSync(path.join(expDir, f), "utf8"))).slug);
      const dbExperiences = (await db.experience.findMany({ select: { slug: true } })).map((e) => e.slug);
      const known = { experiences: new Set([...fileExperiences, ...dbExperiences]), cabs: new Set(listCabSlugs()) };

      // 1. Read and check every file first.
      const dir = path.join("src", "content", "destinations", "data");
      const plans: { slug: string; name: string; content: Record<string, unknown> }[] = [];
      for (const file of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
        const parsed = destinationSchema.safeParse(JSON.parse(readFileSync(path.join(dir, file), "utf8")));
        if (!parsed.success) {
          const first = parsed.error.issues[0];
          throw new Error(`${file} fails the destination check at "${first?.path.join(".")}": ${first?.message}`);
        }
        if (`${parsed.data.slug}.json` !== file) throw new Error(`${file}: its slug is "${parsed.data.slug}"; the file name must match.`);
        const broken = Object.entries(checkDestinationReferences(parsed.data, known));
        if (broken.length) {
          const lines = broken.map(([at, msg]) => `  ${at}: ${msg}`).join("\n");
          throw new Error(`${file} links to pages that don't exist:\n${lines}`);
        }
        const { slug, ...content } = parsed.data;
        plans.push({ slug, name: content.name, content });
      }

      // 2. Compare with the database and write.
      const existing = new Map((await db.destination.findMany({ select: { slug: true, content: true, name: true } })).map((d) => [d.slug, d]));
      const counts = { added: 0, updated: 0, unchanged: 0 };
      for (const p of plans) {
        const fileContent = JSON.parse(JSON.stringify(p.content)) as Record<string, unknown>;
        const stored = existing.get(p.slug);
        if (!stored) {
          counts.added++;
          console.log(`  + ${p.slug}  (${p.name})`);
          if (!dryRun) await db.destination.create({ data: { slug: p.slug, status: "published", name: p.name, content: fileContent as object } });
        } else if (!isDeepStrictEqual(stored.content, fileContent) || stored.name !== p.name) {
          counts.updated++;
          console.log(`  ~ ${p.slug}  (${p.name})`);
          if (!dryRun) {
            await db.destination.update({ where: { slug: p.slug }, data: { content: fileContent as object, name: p.name, updatedById: null, updatedByName: null } });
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

/**
 * src/content/tours/*.json (copies of the old site's tour pages) and the card list in
 * src/content/tour-archive.json → `tours`.
 *
 * The files keep the old site's shape; each one is turned into a `tourSchema` tour here:
 * - `url` is dropped (it is always /tours/<slug>/), and so is the WordPress form id.
 * - The card comes from /tours/: its photo (the tour's first photo if it had none) and
 *   its "includes" words. Its title, duration and price now come from the tour itself.
 * - Suggested tours keep only their slugs; their cards are built from those tours.
 * - The order of /tours/ becomes `sortOrder`.
 */
async function toursImporter(): Promise<Importer> {
  const { tourSchema } = await import("@/content/tours/schema");
  const dir = path.join("src", "content", "tours");
  const slugOf = (href: string) => /^\/tours\/([a-z0-9-]+)\/$/.exec(href)?.[1] ?? null;

  type OldTour = Record<string, unknown> & {
    slug: string;
    gallery: { src: string }[];
    enquiry: { formTitle: string; adultsMax: number | null; childrenMax: number | null };
    related: { title: string; items: { href: string }[] } | null;
  };
  type ArchiveCard = { href: string; image: string | null; includes: string[] };

  return {
    name: "Tours",
    async run(db, dryRun) {
      const archive = JSON.parse(readFileSync(path.join("src", "content", "tour-archive.json"), "utf8")) as { cards: ArchiveCard[] };
      const cards = new Map<string, { card: ArchiveCard; order: number }>();
      archive.cards.forEach((card, i) => {
        const slug = slugOf(card.href);
        if (!slug) throw new Error(`tour-archive.json: card ${i + 1} links to "${card.href}", not a tour.`);
        cards.set(slug, { card, order: (i + 1) * 10 });
      });

      // 1. Read, convert and check every file first.
      const files = readdirSync(dir).filter((f) => f.endsWith(".json") && f !== "index.json").sort();
      const plans: { slug: string; title: string; sortOrder: number; content: Record<string, unknown> }[] = [];
      for (const file of files) {
        const old = JSON.parse(readFileSync(path.join(dir, file), "utf8")) as OldTour;
        const fromArchive = cards.get(old.slug);
        if (!fromArchive) throw new Error(`${file}: not on the /tours/ list (tour-archive.json), so it has no card.`);
        const { related, enquiry, ...rest } = old;
        delete rest.url;
        const converted = {
          ...rest,
          enquiry: { formTitle: enquiry.formTitle, adultsMax: enquiry.adultsMax, childrenMax: enquiry.childrenMax },
          card: { image: fromArchive.card.image ?? old.gallery[0]?.src ?? null, includes: fromArchive.card.includes },
          related: related && {
            title: related.title,
            slugs: related.items.map((item, i) => {
              const slug = slugOf(item.href);
              if (!slug) throw new Error(`${file}: suggested tour ${i + 1} links to "${item.href}", not a tour.`);
              return slug;
            }),
          },
        };
        const parsed = tourSchema.safeParse(converted);
        if (!parsed.success) {
          const first = parsed.error.issues[0];
          throw new Error(`${file} fails the tour check at "${first?.path.join(".")}": ${first?.message}`);
        }
        if (`${parsed.data.slug}.json` !== file) throw new Error(`${file}: its slug is "${parsed.data.slug}"; the file name must match.`);
        const { slug, ...content } = parsed.data;
        plans.push({ slug, title: content.title, sortOrder: fromArchive.order, content });
      }
      const missing = [...cards.keys()].filter((slug) => !plans.some((p) => p.slug === slug));
      if (missing.length) throw new Error(`tour-archive.json lists tours that have no file: ${missing.join(", ")}`);

      // Suggested tours must exist (in the files or already in the database).
      const existing = new Map(
        (await db.tour.findMany({ select: { slug: true, content: true, title: true, sortOrder: true } })).map((t) => [t.slug, t]),
      );
      const known = new Set([...plans.map((p) => p.slug), ...existing.keys()]);
      for (const p of plans) {
        const related = (p.content.related as { slugs: string[] } | null)?.slugs ?? [];
        const broken = related.filter((slug) => !known.has(slug));
        if (broken.length) throw new Error(`${p.slug}.json suggests tours that don't exist: ${broken.join(", ")}`);
      }

      // 2. Compare with the database and write.
      const counts = { added: 0, updated: 0, unchanged: 0 };
      for (const p of plans) {
        const fileContent = JSON.parse(JSON.stringify(p.content)) as Record<string, unknown>;
        const stored = existing.get(p.slug);
        // title is a copy of the content, kept for the admin search.
        const columns = { title: p.title, sortOrder: p.sortOrder };
        if (!stored) {
          counts.added++;
          console.log(`  + ${p.slug}  (${p.title})`);
          if (!dryRun) await db.tour.create({ data: { slug: p.slug, status: "published", content: fileContent as object, ...columns } });
        } else if (!isDeepStrictEqual(stored.content, fileContent) || stored.title !== p.title || stored.sortOrder !== p.sortOrder) {
          counts.updated++;
          console.log(`  ~ ${p.slug}  (${p.title})`);
          if (!dryRun) {
            await db.tour.update({ where: { slug: p.slug }, data: { content: fileContent as object, ...columns, updatedById: null, updatedByName: null } });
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
