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
 *   npm run content:import -- --only cabs     cab pages, the /cars/ page, the cab form, redirects
 *   npm run content:import -- --only pages    old-site pages whose category has moved (MOVE_PLAN.md)
 *
 * Tours take their card's route and short description from the package list pages, so
 * import tours before (or with) pages: --only tours --only pages.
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
 * are checked for suggested tours that don't exist; cab pages for tour rails that
 * point at tours that don't exist, and redirects for old addresses that are live pages.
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
  cabs: cabsImporter,
  pages: pagesImporter,
};

// ─── Old-site pages (src/content/pages) ──────────────────────────────────────

type OldCard = { title: string; href: string | null; images: string[]; duration: string; price: string; lines: string[]; cta?: string };
type OldBlock = { type: string; level?: number; text?: string; items?: unknown[] } & Record<string, unknown>;
type OldPageFile = {
  url: string;
  key: string;
  template: string;
  seo: { title: string; description: string; canonical: string; robots?: string };
  hero: { src: string; alt: string } | null;
  blocks: OldBlock[];
};

const PAGES_DIR = path.join("src", "content", "pages");

/** pages/index.json, in the old site's order. */
function readPageIndex(): { url: string; key: string; template: string }[] {
  return (JSON.parse(readFileSync(path.join(PAGES_DIR, "index.json"), "utf8")) as { pages: { url: string; key: string; template: string }[] }).pages;
}

function readPageFile(key: string): OldPageFile {
  return JSON.parse(readFileSync(path.join(PAGES_DIR, `${key}.json`), "utf8")) as OldPageFile;
}

/** "/tours/<slug>/" → slug; anything else → null. */
const oldTourSlug = (href: string | null) => /^\/tours\/([a-z0-9-]+)\/$/.exec(href ?? "")?.[1] ?? null;

/** The include words the tour cards use ("Hotel", "Breakfast"…). */
const INCLUDE_WORDS = new Set(["Hotel", "Transportation", "Breakfast", "Sightseeing", "Camping", "Activities"]);

/** A card group as the old site drew it: big package cards (with a write-up), vehicle cards, or a row of small cards. */
function oldCardKind(items: OldCard[]): "package" | "vehicle" | "rail" {
  if (items.every((c) => !c.href)) return "vehicle";
  if (items.some((c) => c.lines.join(" ").length > 220)) return "package";
  return "rail";
}

/**
 * A big package card's lines: [place, then route / write-up / include words in that
 * order, any of them missing]. Told apart by what they look like, since some cards
 * skip the route or the write-up: a route has "(1N)" or "+1 More", or is short and
 * not an include word; a write-up is long.
 */
function splitPackageLines(lines: string[]): { place: string; route?: string; summary?: string } {
  const [place = "", ...rest] = lines;
  let route: string | undefined;
  let summary: string | undefined;
  for (const line of rest) {
    if (INCLUDE_WORDS.has(line)) continue;
    if (/\(\s*\d+\s*N\s*\)|\+\d+ More/i.test(line) || line.length <= 60) route ??= line;
    else summary ??= line;
  }
  return { place, ...(route && { route }), ...(summary && { summary }) };
}

/**
 * Route and write-up of every tour on a package list's big cards, by tour slug. They
 * move onto the tour's own card (MOVE_PLAN.md 4.5), so they must read the same on
 * every page that shows the tour.
 */
function packageCardTexts(): Map<string, { route?: string; summary?: string }> {
  const texts = new Map<string, { route?: string; summary?: string; from: string }>();
  for (const entry of readPageIndex()) {
    for (const block of readPageFile(entry.key).blocks) {
      if (block.type !== "cards") continue;
      const items = block.items as OldCard[];
      if (oldCardKind(items) !== "package") continue;
      for (const card of items) {
        const slug = oldTourSlug(card.href);
        if (!slug) continue;
        const { route, summary } = splitPackageLines(card.lines);
        const seen = texts.get(slug);
        if (seen && (seen.route !== route || seen.summary !== summary)) {
          throw new Error(`${entry.key}.json: the big card for "${slug}" has a different route or write-up than on ${seen.from}.json.`);
        }
        texts.set(slug, { ...(route && { route }), ...(summary && { summary }), from: entry.key });
      }
    }
  }
  return new Map([...texts].map(([slug, { route, summary }]) => [slug, { ...(route && { route }), ...(summary && { summary }) }]));
}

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
  const { checkDestinationReferences } = await import("@/features/destinations/server/destination-references");

  return {
    name: "Destinations",
    async run(db, dryRun) {
      // Pages a destination may link to: experiences and /cars/ pages, in the database or
      // in the files (so a dry run on an empty database still passes). Drafts count.
      const expDir = path.join("src", "content", "experiences", "data");
      const fileExperiences = readdirSync(expDir)
        .filter((f) => f.endsWith(".json"))
        .map((f) => experienceSchema.parse(JSON.parse(readFileSync(path.join(expDir, f), "utf8"))).slug);
      const dbExperiences = (await db.experience.findMany({ select: { slug: true } })).map((e) => e.slug);
      const fileCabs = (JSON.parse(readFileSync(path.join("src", "content", "cabs", "index.json"), "utf8")) as { slugs: string[] }).slugs;
      const dbCabs = (await db.cabPage.findMany({ select: { slug: true } })).map((c) => c.slug);
      const known = { experiences: new Set([...fileExperiences, ...dbExperiences]), cabs: new Set([...fileCabs, ...dbCabs]) };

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
 *   Its route and short description come from the big cards on the package list pages
 *   (src/content/pages), for the tours those pages show.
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

      // Route and write-up from the package list pages' big cards (the same on every page).
      const packageTexts = packageCardTexts();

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
          card: {
            image: fromArchive.card.image ?? old.gallery[0]?.src ?? null,
            includes: fromArchive.card.includes,
            ...packageTexts.get(old.slug),
          },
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

/**
 * src/content/cabs/ (copies of the old site's /cars/ pages) → `cab_pages`, the /cars/
 * page and the booking form's options → `content_settings`, redirects.json → `redirects`.
 *
 * The page files keep the old site's shape; each one is turned into a `cabPageSchema` page:
 * - `url` and `seo.canonical` are dropped (always /cars/<slug>/; checked first).
 * - `features` is dropped: the page hasn't shown it since the client asked to remove it.
 * - The first block, the page's h1, becomes `title`.
 * - "cards" blocks (copies of tour cards) become "tours" blocks that keep only the tour
 *   slugs; their cards are built from the tours themselves.
 * The form loses `cf7FormId` (the old WordPress form).
 */
async function cabsImporter(): Promise<Importer> {
  const { cabPageSchema, cabIndexSchema, cabFormSchema, CAB_SETTING_KEYS } = await import("@/content/cabs/schema");
  const { cabPath } = await import("@/content/cabs/slugs");
  const { redirectSchema } = await import("@/content/redirects/schema");
  const { tourSlugFromHref } = await import("@/content/tours/slugs");
  const dir = path.join("src", "content", "cabs");
  const NOT_PAGES = new Set(["index.json", "_index.json", "form.json", "redirects.json"]);
  const read = (file: string) => JSON.parse(readFileSync(path.join(dir, file), "utf8")) as Record<string, unknown>;

  type OldBlock = Record<string, unknown> & { type: string };
  type OldPage = { slug: string; url: string; seo: { title: string; description: string; canonical: string }; heroImage: string | null; features?: unknown; blocks: OldBlock[] };

  /** Old page file → the shape `cabPageSchema` checks (with the slug; "" for /cars/). */
  function convert(file: string, old: OldPage): Record<string, unknown> {
    const expected = old.slug ? cabPath(old.slug) : "/cars/";
    if (old.url !== expected || old.seo.canonical !== expected) {
      throw new Error(`${file}: url "${old.url}" / canonical "${old.seo.canonical}" should both be ${expected}.`);
    }
    const [h1, ...blocks] = old.blocks;
    if (!h1 || h1.type !== "heading" || h1.level !== 1) throw new Error(`${file}: the first block should be the page's h1.`);
    return {
      slug: old.slug,
      seo: { title: old.seo.title, description: old.seo.description },
      title: h1.text,
      heroImage: old.heroImage,
      blocks: blocks.map((block, i) => {
        if (block.type !== "cards") return block;
        const items = block.items as { href: string }[];
        return {
          type: "tours",
          ...(block.title !== undefined && { title: block.title }),
          slugs: items.map((item, j) => {
            const slug = tourSlugFromHref(item.href);
            if (!slug) throw new Error(`${file}: block ${i + 2}, card ${j + 1} links to "${item.href}", not a tour.`);
            return slug;
          }),
        };
      }),
    };
  }

  function check<T>(file: string, what: string, schema: { safeParse(v: unknown): { success: true; data: T } | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } } }, value: unknown): T {
    const parsed = schema.safeParse(value);
    if (parsed.success) return parsed.data;
    const first = parsed.error.issues[0];
    throw new Error(`${file} fails the ${what} check at "${first?.path.join(".")}": ${first?.message}`);
  }

  return {
    name: "Cab pages, /cars/ page, cab form, redirects",
    async run(db, dryRun) {
      // 1. Read, convert and check every file first.
      const listed = (read("index.json") as { slugs: string[] }).slugs;
      const files = readdirSync(dir).filter((f) => f.endsWith(".json") && !NOT_PAGES.has(f)).sort();
      const notListed = files.filter((f) => !listed.includes(f.replace(/\.json$/, "")));
      const noFile = listed.filter((slug) => !files.includes(`${slug}.json`));
      if (notListed.length || noFile.length) throw new Error(`index.json and the page files disagree: ${[...notListed, ...noFile].join(", ")}`);

      const pages: { slug: string; title: string; content: Record<string, unknown> }[] = [];
      for (const file of files) {
        const page = check(file, "cab page", cabPageSchema, convert(file, read(file) as unknown as OldPage));
        if (`${page.slug}.json` !== file) throw new Error(`${file}: its slug is "${page.slug}"; the file name must match.`);
        const { slug, ...content } = page;
        pages.push({ slug, title: content.title, content });
      }
      // The /cars/ page has no slug; the form loses the WordPress form id.
      const indexRaw = convert("_index.json", read("_index.json") as unknown as OldPage);
      delete indexRaw.slug;
      const indexPage = check("_index.json", "/cars/ page", cabIndexSchema, indexRaw);
      const formRaw = read("form.json");
      delete formRaw.cf7FormId;
      const form = check("form.json", "cab form", cabFormSchema, formRaw);
      const redirects = (JSON.parse(readFileSync(path.join(dir, "redirects.json"), "utf8")) as unknown[]).map((r, i) =>
        check(`redirects.json (row ${i + 1})`, "redirect", redirectSchema, r),
      );

      // Tour rails must point at tours that exist (in the files or already in the database).
      const tourFiles = readdirSync(path.join("src", "content", "tours"))
        .filter((f) => f.endsWith(".json") && f !== "index.json")
        .map((f) => f.replace(/\.json$/, ""));
      const tours = new Set([...tourFiles, ...(await db.tour.findMany({ select: { slug: true } })).map((t) => t.slug)]);
      for (const [name, blocks] of [...pages.map((p) => [`${p.slug}.json`, p.content.blocks] as const), ["_index.json", indexPage.blocks] as const]) {
        const broken = (blocks as { type: string; slugs?: string[] }[]).flatMap((b) => (b.type === "tours" ? b.slugs! : [])).filter((s) => !tours.has(s));
        if (broken.length) throw new Error(`${name} shows tours that don't exist: ${[...new Set(broken)].join(", ")}`);
      }
      // A redirect from a live page's address would hide that page.
      const pagePaths = new Set(["/cars/", ...pages.map((p) => cabPath(p.slug))]);
      const shadowing = redirects.filter((r) => pagePaths.has(r.from));
      if (shadowing.length) throw new Error(`redirects.json redirects away from live cab pages: ${shadowing.map((r) => r.from).join(", ")}`);
      const dupes = redirects.filter((r, i) => redirects.findIndex((o) => o.from === r.from) !== i);
      if (dupes.length) throw new Error(`redirects.json lists an old address twice: ${dupes.map((r) => r.from).join(", ")}`);

      const plain = (v: unknown) => JSON.parse(JSON.stringify(v)) as Record<string, unknown>;
      const summary = (what: string, c: { added: number; updated: number; unchanged: number }) =>
        console.log(`  ${what}: ${c.added} added, ${c.updated} updated, ${c.unchanged} unchanged${dryRun ? " (dry run)" : ""}.`);

      // 2. Cab pages: compare with the database and write.
      const existing = new Map((await db.cabPage.findMany({ select: { slug: true, content: true, title: true } })).map((p) => [p.slug, p]));
      const counts = { added: 0, updated: 0, unchanged: 0 };
      for (const p of pages) {
        const fileContent = plain(p.content);
        const stored = existing.get(p.slug);
        if (!stored) {
          counts.added++;
          console.log(`  + ${p.slug}  (${p.title})`);
          if (!dryRun) await db.cabPage.create({ data: { slug: p.slug, status: "published", title: p.title, content: fileContent as object } });
        } else if (!isDeepStrictEqual(stored.content, fileContent) || stored.title !== p.title) {
          counts.updated++;
          console.log(`  ~ ${p.slug}  (${p.title})`);
          if (!dryRun) await db.cabPage.update({ where: { slug: p.slug }, data: { title: p.title, content: fileContent as object, updatedById: null, updatedByName: null } });
        } else {
          counts.unchanged++;
        }
      }
      summary("Cab pages", counts);
      const extra = [...existing.keys()].filter((slug) => !pages.some((p) => p.slug === slug));
      if (extra.length) console.log(`  Cab pages in the database but not in the files (left as they are): ${extra.join(", ")}`);

      // 3. The /cars/ page and the form: one record each.
      const settingCounts = { added: 0, updated: 0, unchanged: 0 };
      for (const [key, value] of [[CAB_SETTING_KEYS.index, indexPage], [CAB_SETTING_KEYS.form, form]] as const) {
        const fileContent = plain(value);
        const stored = await db.contentSetting.findUnique({ where: { key }, select: { content: true } });
        if (!stored) {
          settingCounts.added++;
          console.log(`  + ${key}`);
          if (!dryRun) await db.contentSetting.create({ data: { key, content: fileContent as object } });
        } else if (!isDeepStrictEqual(stored.content, fileContent)) {
          settingCounts.updated++;
          console.log(`  ~ ${key}`);
          if (!dryRun) await db.contentSetting.update({ where: { key }, data: { content: fileContent as object, updatedById: null, updatedByName: null } });
        } else {
          settingCounts.unchanged++;
        }
      }
      summary("/cars/ page and cab form", settingCounts);

      // 4. Redirects, matched by the old address.
      const storedRedirects = new Map((await db.redirect.findMany({ select: { fromPath: true, toPath: true, statusCode: true } })).map((r) => [r.fromPath, r]));
      const redirectCounts = { added: 0, updated: 0, unchanged: 0 };
      for (const r of redirects) {
        const stored = storedRedirects.get(r.from);
        if (!stored) {
          redirectCounts.added++;
          console.log(`  + ${r.from} → ${r.to}`);
          if (!dryRun) await db.redirect.create({ data: { fromPath: r.from, toPath: r.to, statusCode: r.status } });
        } else if (stored.toPath !== r.to || stored.statusCode !== r.status) {
          redirectCounts.updated++;
          console.log(`  ~ ${r.from} → ${r.to}`);
          if (!dryRun) await db.redirect.update({ where: { fromPath: r.from }, data: { toPath: r.to, statusCode: r.status, updatedById: null, updatedByName: null } });
        } else {
          redirectCounts.unchanged++;
        }
      }
      summary("Redirects", redirectCounts);
      const extraRedirects = [...storedRedirects.keys()].filter((from) => !redirects.some((r) => r.from === from));
      if (extraRedirects.length) console.log(`  Redirects in the database but not in the file (left as they are): ${extraRedirects.join(", ")}`);
    },
  };
}

/**
 * src/content/pages/*.json (copies of the old site's pages) → `pages`, for the categories
 * that have moved into the database (MOVED_PAGE_CATEGORIES: the tour package lists, the
 * guides, the route guide, the company and legal pages, and the 4 taxi pages). The other
 * pages, and the blog, stay in their JSON for now.
 *
 * Each file is turned into a `pageSchema` page (MOVE_PLAN.md, section 11, step 1):
 * - `seo.canonical` is dropped (always the page's own address; checked first).
 * - The level-1 heading becomes `title` and leaves the blocks. Where the old page had
 *   none, a title paragraph or the first heading does (see `findTitle`).
 * - A heading right before a card group becomes that group's title.
 * - Card groups that link to tours become `tours` blocks that keep only the tour slugs;
 *   their cards are built from the tours. The big "package" cards keep the page's place
 *   label once on the block (3 badly written labels fixed); their route and write-up are
 *   on the tours (see the tours importer). A tour listed twice in one row of small cards
 *   is kept once.
 * - Other card groups become `cards` (links to pages) or `vehicles` (taxi pages).
 * - Order (counted inside each category): Meghalaya pages first, then Shillong, then the
 *   old site's order.
 */
async function pagesImporter(): Promise<Importer> {
  const { pageSchema } = await import("@/content/pages/schema");
  const { isMovedCategory, legacyPageCategory, LOCKED_TAXI_PATHS } = await import("@/content/pages/categories");

  /** Place labels written badly on the old site (MOVE_PLAN.md 4.5). */
  const PLACE_FIXES: Record<string, string> = {
    "Arunachal pradesh,tawang": "Arunachal Pradesh, Tawang",
    "Majuli,guwahati": "Majuli, Guwahati",
    "Mawsynram,shillong": "Mawsynram, Shillong",
  };

  function convertCards(file: string, at: number, items: OldCard[], title: string | undefined): Record<string, unknown> {
    const titled = title !== undefined ? { title } : {};
    const kind = oldCardKind(items);
    if (kind === "vehicle") {
      return {
        type: "vehicles",
        ...titled,
        items: items.map((c) => ({ name: c.title, image: c.images[0] ?? null, price: c.price, lines: c.lines, cta: c.cta ?? "" })),
      };
    }
    const slugs = items.map((c) => oldTourSlug(c.href));
    if (slugs.every((s) => s !== null)) {
      if (kind === "rail") {
        // Some old groups list a tour twice; linked cards would be two identical cards.
        const once = [...new Set(slugs)];
        if (once.length < slugs.length) {
          console.log(`  (${file}: "${title ?? "tour cards"}" lists ${slugs.length - once.length} tour(s) twice; shown once)`);
        }
        return { type: "tours", ...titled, layout: "rail", slugs: once };
      }
      const places = new Set(items.map((c) => splitPackageLines(c.lines).place));
      if (places.size !== 1) throw new Error(`${file}: block ${at + 1} has big cards with different places: ${[...places].join(" / ")}.`);
      const [place] = places as Set<string>;
      return { type: "tours", ...titled, layout: "package", ...(place && { place: PLACE_FIXES[place] ?? place }), slugs };
    }
    if (slugs.some((s) => s !== null)) throw new Error(`${file}: block ${at + 1} mixes tour cards and page cards.`);
    return { type: "cards", ...titled, items: items.map((c) => ({ title: c.title, href: c.href, image: c.images[0] ?? null })) };
  }

  /** "Last updated: Mar 20, 2025" / "Last updated March 20, 2025" → "2025-03-20". */
  function lastUpdatedOf(text: string): string | null {
    const m = /^Last updated:?\s+([A-Z][a-z]{2})[a-z]*\.?\s+(\d{1,2}),\s*(\d{4})$/.exec(text.trim());
    const month = m ? ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].indexOf(m[1]!) + 1 : 0;
    return m && month ? `${m[3]}-${String(month).padStart(2, "0")}-${m[2]!.padStart(2, "0")}` : null;
  }

  const paragraphText = (b: OldBlock) => (b.type === "p" ? (b.content as { text: string }[]).map((r) => r.text).join("").trim() : null);

  /**
   * The Sightseeing taxi page's FAQ is plain paragraphs: a bold "1. Question?" and the
   * paragraphs under it (decision T3). They become one `faq` block; the number goes, and an
   * answer's paragraphs run on in one answer. It starts at the heading that says "Frequently
   * Asked Questions" and ends at the next heading.
   */
  function faqFromParagraphs(file: string, blocks: OldBlock[]): OldBlock[] {
    const start = blocks.findIndex((b) => b.type === "heading" && /^Frequently Asked Questions/i.test(b.text ?? ""));
    if (start < 0) throw new Error(`${file}: no "Frequently Asked Questions" heading.`);
    let end = start + 1;
    while (end < blocks.length && blocks[end]!.type === "p") end++;
    type Run = { text: string; bold?: boolean; href?: string };
    const runsOf = (b: OldBlock) => b.content as Run[];
    const questionOf = (b: OldBlock) => {
      const runs = runsOf(b);
      const text = runs.map((r) => r.text).join("").trim();
      return runs.length === 1 && runs[0]!.bold && /^\d+\.\s+\S/.test(text) ? text.replace(/^\d+\.\s+/, "") : null;
    };
    const items: { question: string; answer: Run[] }[] = [];
    for (const b of blocks.slice(start + 1, end)) {
      const question = questionOf(b);
      if (question) items.push({ question, answer: [] });
      else if (items.length) {
        const answer = items[items.length - 1]!.answer;
        if (answer.length) answer.push({ text: " " });
        answer.push(...runsOf(b));
      } else throw new Error(`${file}: a paragraph before the first FAQ question.`);
    }
    if (items.length !== 11 || items.some((q) => !q.answer.length)) throw new Error(`${file}: expected 11 FAQ questions with answers, found ${items.length}.`);
    return [...blocks.slice(0, start + 1), { type: "faq", items }, ...blocks.slice(end)];
  }

  /**
   * Taxi pages (MOVE_PLAN.md, phase 4): "₹ Get Instant Fare" under the Shillong Taxi title
   * was plain text; it jumps to the booking box (decision T5a).
   */
  function taxiPageBlocks(file: string, url: string, blocks: OldBlock[]): OldBlock[] {
    // Pages have headings down to level 4; the 5 attraction names ("1. Umiam Lake") on
    // Shillong Taxi are level 5 (under a level 2), so they become level 4.
    let rest = blocks.map((b) => (b.type === "heading" && (b.level ?? 0) > 4 ? { ...b, level: 4 } : b));
    if (url === "/shillong-sightseeing-taxi/") rest = faqFromParagraphs(file, rest);
    if (url === "/shillong-taxi/") {
      let linked = 0;
      rest = rest.map((b) => {
        const runs = b.type === "p" ? (b.content as { text: string; href?: string }[]) : [];
        if (!runs.some((r) => r.text.includes("Get Instant Fare") && !r.href)) return b;
        linked++;
        return { ...b, content: runs.map((r) => (r.text.includes("Get Instant Fare") && !r.href ? { ...r, href: "#book" } : r)) };
      });
      if (linked !== 1) throw new Error(`${file}: expected one "Get Instant Fare" line, found ${linked}.`);
    }
    return rest;
  }

  /**
   * Company and legal pages (MOVE_PLAN.md, phase 3): what leaves the blocks before the
   * rest is converted.
   * - Legal: the "Last updated …" line becomes `lastUpdated`.
   * - Contact Us: the typed name, phone, email and address go (shown from business.ts).
   * - Blank paragraphs go (About Us ends with an invisible WhatsApp icon link).
   */
  function fixedPageBlocks(file: string, url: string, category: string, blocks: OldBlock[]): { blocks: OldBlock[]; lastUpdated?: string } {
    if (category !== "company" && category !== "legal") return { blocks };
    let rest = blocks.filter((b) => paragraphText(b) !== "");
    let lastUpdated: string | undefined;
    if (category === "legal") {
      const dated = rest.filter((b) => /^Last updated/i.test(paragraphText(b) ?? ""));
      const date = dated.length === 1 ? lastUpdatedOf(paragraphText(dated[0]!)!) : null;
      if (!date) throw new Error(`${file}: expected one "Last updated <Month day, year>" line.`);
      lastUpdated = date;
      rest = rest.filter((b) => b !== dated[0]);
    }
    if (url === "/contact-us/") {
      const typed = rest.filter((b) => /^(Name|Sales\/Support|Email|Address)\s*:/.test(paragraphText(b) ?? ""));
      if (typed.length !== 4) throw new Error(`${file}: expected the typed name, phone, email and address lines, found ${typed.length}.`);
      rest = rest.filter((b) => !typed.includes(b));
    }
    return { blocks: rest, ...(lastUpdated && { lastUpdated }) };
  }

  /**
   * The page's title (h1) and the block it came from, which leaves the blocks:
   * - its level-1 heading; else (25 guides have none, MOVE_PLAN.md decision 10.4)
   * - a title the old site wrote as the first paragraph ("Guwahati Tourism"); else
   * - the first block, when it is a heading ("Shillong Tourist Places"), which is what
   *   the old page showed as its title.
   */
  function findTitle(file: string, blocks: OldBlock[]): { title: string; from: OldBlock } {
    const h1s = blocks.filter((b) => b.type === "heading" && b.level === 1);
    if (h1s.length > 1) throw new Error(`${file}: has ${h1s.length} level-1 headings; it needs one title.`);
    if (h1s[0]) return { title: h1s[0].text!, from: h1s[0] };
    const [first] = blocks;
    if (first?.type === "p") {
      const runs = first.content as { text: string; href?: string }[];
      const text = runs.map((r) => r.text).join("").trim();
      if (text && text.length <= 80 && !runs.some((r) => r.href)) return { title: text, from: first };
    }
    if (first?.type === "heading") return { title: first.text!, from: first };
    throw new Error(`${file}: has no level-1 heading, and its first block is neither a short title paragraph nor a heading.`);
  }

  /** Old page file → the shape `pageSchema` checks. */
  function convert(entry: { url: string; key: string; template: string }, category: string, old: OldPageFile): Record<string, unknown> {
    const file = `${entry.key}.json`;
    if (old.url !== entry.url || old.seo.canonical !== entry.url) {
      throw new Error(`${file}: url "${old.url}" / canonical "${old.seo.canonical}" should both be ${entry.url}.`);
    }
    const fixed = fixedPageBlocks(file, entry.url, category, old.blocks);
    const source = category === "taxi" ? taxiPageBlocks(file, entry.url, fixed.blocks) : fixed.blocks;
    const lastUpdated = fixed.lastUpdated;
    // The Privacy Policy has no heading to take its title from (decision 10.4).
    const { title, from } = entry.url === "/privacy-policy/" ? { title: "Privacy Policy", from: null } : findTitle(file, source);
    const blocks: Record<string, unknown>[] = [];
    for (let i = 0; i < source.length; i++) {
      const block = source[i]!;
      if (block === from) continue;
      const next = source[i + 1];
      if (block.type === "heading" && next?.type === "cards") {
        // The heading becomes the card group's own title.
        blocks.push(convertCards(file, i + 1, next.items as OldCard[], block.text));
        i++;
        continue;
      }
      if (block.type === "cards") blocks.push(convertCards(file, i, block.items as OldCard[], undefined));
      else blocks.push(block);
    }
    return {
      path: entry.url,
      layout: category === "taxi" ? "taxi" : "standard",
      category,
      seo: { title: old.seo.title, description: old.seo.description, ...(old.seo.robots && { robots: old.seo.robots }) },
      title,
      hero: old.hero,
      blocks,
      ...(lastUpdated && { lastUpdated }),
    };
  }

  return {
    name: "Pages (old-site pages that moved into the database)",
    async run(db, dryRun) {
      // 1. Read, convert and check every moved page first.
      const moved = readPageIndex().flatMap((entry) => {
        const category = legacyPageCategory(entry.url, entry.template);
        return category && isMovedCategory(category) ? [{ entry, category }] : [];
      });
      const rank = (url: string) => (url.includes("meghalaya") ? 0 : url.includes("shillong") ? 1 : 2);
      const ordered = moved.map((m, i) => ({ ...m, i })).sort((a, b) => rank(a.entry.url) - rank(b.entry.url) || a.i - b.i);
      const positions = new Map<string, number>(); // the order counts inside each category
      const pages = ordered.map(({ entry, category }) => {
        const position = (positions.get(category) ?? 0) + 1;
        positions.set(category, position);
        const parsed = pageSchema.safeParse(convert(entry, category, readPageFile(entry.key)));
        if (!parsed.success) {
          const first = parsed.error.issues[0];
          throw new Error(`${entry.key}.json fails the page check at "${first?.path.join(".")}": ${first?.message}`);
        }
        const { path: pagePath, layout, category: cat, ...content } = parsed.data;
        return { path: pagePath, layout, category: cat, title: content.title, sortOrder: position * 10, content };
      });

      // Tour cards must point at tours that exist (in the files or already in the database).
      const tourFiles = readdirSync(path.join("src", "content", "tours"))
        .filter((f) => f.endsWith(".json") && f !== "index.json")
        .map((f) => f.replace(/\.json$/, ""));
      const tours = new Set([...tourFiles, ...(await db.tour.findMany({ select: { slug: true } })).map((t) => t.slug)]);
      for (const p of pages) {
        const broken = p.content.blocks.flatMap((b) => (b.type === "tours" ? b.slugs : [])).filter((s) => !tours.has(s));
        if (broken.length) throw new Error(`${p.path} shows tours that don't exist: ${[...new Set(broken)].join(", ")}`);
      }

      // 2. Compare with the database and write. A page's published/draft status is kept.
      const existing = new Map(
        (
          await db.page.findMany({ select: { path: true, layout: true, category: true, locked: true, content: true, title: true, sortOrder: true } })
        ).map((p) => [p.path, p]),
      );
      const counts = { added: 0, updated: 0, unchanged: 0 };
      for (const p of pages) {
        const fileContent = JSON.parse(JSON.stringify(p.content)) as Record<string, unknown>;
        // Fixed pages: company and legal (the footer), and the 4 taxi pages (header and footer).
        const locked = p.category === "company" || p.category === "legal" || LOCKED_TAXI_PATHS.has(p.path);
        const columns = { layout: p.layout, category: p.category, locked, title: p.title, sortOrder: p.sortOrder };
        const stored = existing.get(p.path);
        if (!stored) {
          counts.added++;
          console.log(`  + ${p.path}  (${p.title})`);
          if (!dryRun) await db.page.create({ data: { path: p.path, status: "published", content: fileContent as object, ...columns } });
        } else if (
          !isDeepStrictEqual(stored.content, fileContent) ||
          stored.layout !== p.layout ||
          stored.category !== p.category ||
          stored.locked !== locked ||
          stored.title !== p.title ||
          stored.sortOrder !== p.sortOrder
        ) {
          counts.updated++;
          console.log(`  ~ ${p.path}  (${p.title})`);
          if (!dryRun) await db.page.update({ where: { path: p.path }, data: { content: fileContent as object, ...columns, updatedById: null, updatedByName: null } });
        } else {
          counts.unchanged++;
        }
      }
      const extra = [...existing.keys()].filter((p) => !pages.some((page) => page.path === p));
      console.log(`  ${counts.added} added, ${counts.updated} updated, ${counts.unchanged} unchanged${dryRun ? " (dry run)" : ""}.`);
      if (extra.length) console.log(`  In the database but not in the files (left as they are): ${extra.join(", ")}`);
    },
  };
}

main().catch((error: unknown) => {
  console.error(`\nImport stopped: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
