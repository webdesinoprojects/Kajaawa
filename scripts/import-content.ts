/**
 * Copies the site content from the JSON files in src/content into PostgreSQL.
 * The JSON files are the source: run this once on any new database (yours for
 * testing, the client's at launch) and it gets exactly what the files hold.
 *
 *   npm run content:import                 every content type that lives in the database
 *   npm run content:import -- --dry-run    show what would change, change nothing
 *   npm run content:import -- --only experiences
 *   npm run content:import -- --only destinations
 *   npm run content:import -- --only attractions  one record each (after destinations)
 *   npm run content:import -- --only hotels       one record each (before tours, which stay at them)
 *   npm run content:import -- --only tours
 *   npm run content:import -- --only cabs     cab pages, the /cars/ page, the cab form, redirects
 *   npm run content:import -- --only fares    cab types, fares, taxi packages, stock, booking settings (after cabs)
 *   npm run content:import -- --only pages    old-site pages whose category has moved (MOVE_PLAN.md)
 *   npm run content:import -- --only pages --page /meghalaya-tour-packages/   just these pages (others untouched)
 *   npm run content:import -- --only media    lists the photos in public/media in the gallery
 *   npm run content:import -- --only blog     the old blog post, src/content/blog/posts.json and the /blog/ page text
 *   npm run content:import -- --only settings the home page, /tours/ text and site settings
 *   npm run content:import -- --only reviews  Admin → Reviews (after tours, experiences, destinations)
 *
 * Tours take their card's route and short description from the package list pages, so
 * import tours before (or with) pages: --only tours --only pages.
 *
 * The gallery (media) is different: a photo already listed is never changed, so names
 * and descriptions edited in the admin are kept.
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
  // After destinations: each attraction belongs to one.
  attractions: attractionsImporter,
  // Before tours and experiences: their packages stay at hotels (16 Dec 2026).
  hotels: hotelsImporter,
  tours: toursImporter,
  cabs: cabsImporter,
  fares: faresImporter,
  pages: pagesImporter,
  media: mediaImporter,
  blog: blogImporter,
  settings: settingsImporter,
  // Last: a review points at a tour or experience, or ticks destinations.
  reviews: reviewsImporter,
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

/** `--page <path>`: the pages importer writes only these pages (17 Dec 2026), so admin edits on the others stay. */
let onlyPages: string[] | undefined;

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { "dry-run": { type: "boolean", default: false }, only: { type: "string", multiple: true }, page: { type: "string", multiple: true } },
  });
  onlyPages = values.page?.length ? values.page : undefined;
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
    // Tours and experiences are written in their older shapes (the live site's older code reads
    // them). Once the new code is deployed, the switch to one tour list must follow every import.
    if (!values["dry-run"] && (names.includes("tours") || names.includes("experiences"))) {
      console.log("\nTours and experiences were written in their older shapes. If the new code (one tour list) is deployed, run now:");
      console.log("  npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-one-tour-list.ts");
    }
  } finally {
    await db.$disconnect();
  }
}

/**
 * src/content/reviews/reviews.json → `reviews` (decided 15 Dec 2026). Each review has a fixed
 * id in the file, so it is matched by id: added, overwritten with the file, or left alone.
 * Reviews added in the admin (not in the file) are listed, never deleted. Every review must
 * point at a tour or experience in the database, and its ticked destinations must exist,
 * so import those first; one bad review stops the import before anything is written.
 */
async function reviewsImporter(): Promise<Importer> {
  const { reviewSchema } = await import("@/content/reviews/schema");
  const file = path.join("src", "content", "reviews", "reviews.json");
  const raw = JSON.parse(readFileSync(file, "utf8")) as ({ id: string } & Record<string, unknown>)[];
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const reviews = raw.map((r, i) => {
    if (typeof r.id !== "string" || !UUID.test(r.id)) throw new Error(`${file}, review ${i + 1}: "id" must be a UUID.`);
    const { id, ...rest } = r;
    const parsed = reviewSchema.safeParse(rest);
    if (!parsed.success) throw new Error(`${file}, review ${i + 1} (${String(r.name)}): ${parsed.error.issues.map((x) => `${x.path.join(".")}: ${x.message}`).join("; ")}`);
    return { id, ...parsed.data };
  });
  if (new Set(reviews.map((r) => r.id)).size !== reviews.length) throw new Error(`${file}: two reviews have the same id.`);
  const day = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00.000Z`) : null);

  return {
    name: "Reviews",
    async run(db, dryRun) {
      const [tours, experiences, cabs, taxis, destinations] = await Promise.all([
        db.tour.findMany({ select: { slug: true } }),
        db.experience.findMany({ select: { slug: true } }),
        db.cabPage.findMany({ select: { slug: true } }),
        db.taxiPackage.findMany({ select: { slug: true } }),
        db.destination.findMany({ select: { slug: true } }),
      ]);
      const known = { tour: new Set(tours.map((t) => t.slug)), experience: new Set(experiences.map((e) => e.slug)), cab: new Set(cabs.map((c) => c.slug)), taxi: new Set(taxis.map((t) => t.slug)) };
      const places = new Set(destinations.map((d) => d.slug));
      const problems = reviews.flatMap((r) => [
        ...(r.subject !== "general" && !known[r.subject].has(r.subjectSlug ?? "") ? [`${r.name}: no ${r.subject} "${r.subjectSlug}" in the database`] : []),
        ...r.destinations.filter((d) => !places.has(d)).map((d) => `${r.name}: no destination "${d}" in the database`),
      ]);
      if (problems.length) throw new Error(`Reviews point at records the database doesn't have (import them first):\n  ${problems.join("\n  ")}`);

      const stored = new Map((await db.review.findMany()).map((r) => [r.id, r]));
      const counts = { added: 0, updated: 0, unchanged: 0 };
      for (const r of reviews) {
        const { id, ...rest } = r;
        const data = { ...rest, date: day(r.date), replyDate: r.reply ? day(r.replyDate) : null };
        const before = stored.get(id);
        if (!before) {
          counts.added++;
          if (!dryRun) await db.review.create({ data: { id, ...data } });
          continue;
        }
        const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
        const now = { ...rest, replyDate: r.reply ? r.replyDate : null };
        const was = {
          status: before.status, subject: before.subject, subjectSlug: before.subjectSlug, destinations: before.destinations, name: before.name, place: before.place,
          date: iso(before.date), rating: before.rating, text: before.text, packageName: before.packageName, reply: before.reply, replyDate: iso(before.replyDate),
        };
        if (isDeepStrictEqual(was, now)) {
          counts.unchanged++;
          continue;
        }
        counts.updated++;
        console.log(`  ~ ${r.name} (${r.subjectSlug ?? "general"})`);
        if (!dryRun) await db.review.update({ where: { id }, data: { ...data, updatedById: null, updatedByName: null } });
      }
      console.log(`  ${counts.added} added, ${counts.updated} updated, ${counts.unchanged} unchanged${dryRun ? " (dry run)" : ""}.`);
      const extra = [...stored.values()].filter((s) => !reviews.some((r) => r.id === s.id));
      if (extra.length) console.log(`  In the database but not in the file (left as they are): ${extra.map((e) => e.name).join(", ")}`);
    },
  };
}

/**
 * The home page, the /tours/ page's text and the site settings (content/settings/defaults.ts),
 * the old shared themes list (kept for the live site until deploy) and the three theme lists
 * for tours, experiences and attractions (content/themes/schema.ts, 15 Dec 2026: the themes
 * the tour, experience and destination files tick) → `content_settings`.
 */
async function settingsImporter(): Promise<Importer> {
  const { homeSchema, siteSchema, toursIndexSchema, SETTING_KEYS } = await import("@/content/settings/schema");
  const { defaultHome, defaultSite, defaultToursIndex } = await import("@/content/settings/defaults");
  const { defaultThemeLists, defaultThemes, themeListsSchema, themesSchema } = await import("@/content/themes/schema");

  return {
    name: "Home page and site settings",
    async run(db, dryRun) {
      // Check them all before writing any.
      const rows = [
        { key: SETTING_KEYS.home, content: homeSchema.parse(defaultHome) as object },
        { key: SETTING_KEYS.toursIndex, content: toursIndexSchema.parse(defaultToursIndex) as object },
        { key: SETTING_KEYS.site, content: siteSchema.parse(defaultSite) as object },
        { key: SETTING_KEYS.themes, content: themesSchema.parse(defaultThemes) as object },
        { key: SETTING_KEYS.themeLists, content: themeListsSchema.parse(defaultThemeLists) as object },
      ];
      for (const { key, content } of rows) {
        const plain = JSON.parse(JSON.stringify(content)) as object;
        const stored = await db.contentSetting.findUnique({ where: { key }, select: { content: true } });
        const state = !stored ? "added" : isDeepStrictEqual(stored.content, plain) ? "unchanged" : "updated";
        console.log(`  ${key}: ${state}${dryRun ? " (dry run)" : ""}.`);
        if (!dryRun && state !== "unchanged") {
          await db.contentSetting.upsert({ where: { key }, create: { key, content: plain }, update: { content: plain, updatedById: null, updatedByName: null } });
        }
      }
    },
  };
}

/**
 * The old blog (src/content/pages/blog*.json) → `blog_posts` and the "blog.index" setting
 * (MOVE_PLAN.md 13.2). The old post's blocks become the Word-style editor's content. Left
 * out of it: the broken date line with its dead author link, and the "Categories blog"
 * line. The main heading becomes the post's title, and its date is the old page's.
 */
async function blogImporter(): Promise<Importer> {
  const { blogPostSchema, blogIndexSchema, BLOG_INDEX_KEY } = await import("@/content/blog/schema");

  type Run = { text: string; bold?: boolean; href?: string };
  type Block = { type: string; level?: number; text?: string; content?: Run[]; items?: Run[][]; ordered?: boolean; src?: string; alt?: string; caption?: string };

  const inline = (runs: Run[]) =>
    runs
      .filter((r) => r.text !== "")
      .map((r) => {
        const marks = [...(r.bold ? [{ type: "bold" }] : []), ...(r.href ? [{ type: "link", attrs: { href: r.href } }] : [])];
        return { type: "text", text: r.text, ...(marks.length && { marks }) };
      });
  const paragraph = (runs: Run[]) => ({ type: "paragraph", content: inline(runs) });
  const toNode = (file: string) => (b: Block) => {
    if (b.type === "p") return paragraph(b.content!);
    if (b.type === "heading") return { type: "heading", attrs: { level: Math.min(4, Math.max(2, b.level!)) }, content: inline([{ text: b.text! }]) };
    if (b.type === "list") return { type: b.ordered ? "orderedList" : "bulletList", content: b.items!.map((item) => ({ type: "listItem", content: [paragraph(item)] })) };
    if (b.type === "image") return { type: "image", attrs: { src: b.src, alt: b.alt ?? "", caption: b.caption ?? "" } };
    throw new Error(`${file}: a "${b.type}" block can't be turned into blog content.`);
  };
  const doc = (file: string, blocks: Block[]) => ({ type: "doc", content: blocks.map(toNode(file)) });
  const textOf = (b: Block | undefined) => (b?.content ?? []).map((r) => r.text).join("");

  /**
   * The old post's date line: the day it was published, then dropped from the text. It is
   * a Meghalaya travel guide on every destination page (16 Dec 2026).
   */
  const POSTS: Record<string, { publishedOn: string; author: string; category?: string; destinations?: string[] }> = {
    "blog__shillong-trip-a-complete-guide-before-you-go": { publishedOn: "2026-10-07", author: "Kajaawa", category: "travel-guides", destinations: [] },
  };

  /**
   * src/content/blog/posts.json: posts written for the new site (16 Dec 2026), the
   * Meghalaya itineraries and travel guides, in the same block format as the old pages.
   */
  type NewPost = Record<string, unknown> & { slug: string; blocks: Block[] };
  const NEW_POSTS_FILE = path.join("src", "content", "blog", "posts.json");

  return {
    name: "Blog",
    async run(db, dryRun) {
      // 1. The posts.
      const posts = Object.entries(POSTS).map(([key, facts]) => {
        const file = `${key}.json`;
        const old = readPageFile(key);
        const slug = /^\/blog\/([^/]+)\/$/.exec(old.url)?.[1];
        let blocks = old.blocks as unknown as Block[];
        if (/^\d{2}-[A-Z][a-z]{2}-\d{4}/.test(textOf(blocks[0]))) blocks = blocks.slice(1);
        if (textOf(blocks.at(-1)).startsWith("Categories ")) blocks = blocks.slice(0, -1);
        const heading = blocks.find((b) => b.type === "heading" && b.level === 1);
        const parsed = blogPostSchema.safeParse({
          slug,
          title: heading?.text,
          summary: old.seo.description,
          cover: old.hero,
          ...facts,
          seo: { title: old.seo.title, description: old.seo.description },
          body: doc(file, blocks.filter((b) => b !== heading)),
          tours: [],
        });
        if (!parsed.success) {
          const first = parsed.error.issues[0];
          throw new Error(`${file} fails the blog post check at "${first?.path.join(".")}": ${first?.message}`);
        }
        return parsed.data;
      });

      for (const { blocks, ...fields } of existsSync(NEW_POSTS_FILE) ? (JSON.parse(readFileSync(NEW_POSTS_FILE, "utf8")) as NewPost[]) : []) {
        const parsed = blogPostSchema.safeParse({ ...fields, body: doc("posts.json", blocks) });
        if (!parsed.success) {
          const first = parsed.error.issues[0];
          throw new Error(`posts.json: "${fields.slug}" fails the blog post check at "${first?.path.join(".")}": ${first?.message}`);
        }
        posts.push(parsed.data);
      }

      // 2. The /blog/ page: the text up to "Wait for…" sits above the posts, the rest below.
      const index = readPageFile("blog");
      const blocks = (index.blocks as unknown as Block[]).filter((b) => !(b.type === "heading" && b.level === 1));
      const split = blocks.findIndex((b) => textOf(b).startsWith("Wait for"));
      const parsedIndex = blogIndexSchema.safeParse({
        seo: { title: index.seo.title, description: index.seo.description },
        title: (index.blocks as unknown as Block[]).find((b) => b.type === "heading" && b.level === 1)?.text,
        hero: index.hero,
        intro: doc("blog.json", split < 0 ? blocks : blocks.slice(0, split)),
        outro: doc("blog.json", split < 0 ? [] : blocks.slice(split)),
      });
      if (!parsedIndex.success) {
        const first = parsedIndex.error.issues[0];
        throw new Error(`blog.json fails the blog page check at "${first?.path.join(".")}": ${first?.message}`);
      }

      // 3. Compare and write.
      const plain = (value: object) => JSON.parse(JSON.stringify(value)) as object;
      const existing = new Map((await db.blogPost.findMany({ select: { slug: true, content: true } })).map((p) => [p.slug, p]));
      const counts = { added: 0, updated: 0, unchanged: 0 };
      for (const { slug, ...rest } of posts) {
        const content = plain(rest);
        const columns = { title: rest.title, publishedOn: new Date(rest.publishedOn) };
        const stored = existing.get(slug);
        if (!stored) {
          counts.added++;
          console.log(`  + ${slug}`);
          if (!dryRun) await db.blogPost.create({ data: { slug, status: "published", content, ...columns } });
        } else if (!isDeepStrictEqual(stored.content, content)) {
          counts.updated++;
          console.log(`  ~ ${slug}`);
          if (!dryRun) await db.blogPost.update({ where: { slug }, data: { content, ...columns, updatedById: null, updatedByName: null } });
        } else {
          counts.unchanged++;
        }
      }
      console.log(`  Posts: ${counts.added} added, ${counts.updated} updated, ${counts.unchanged} unchanged${dryRun ? " (dry run)" : ""}.`);

      const content = plain(parsedIndex.data);
      const stored = await db.contentSetting.findUnique({ where: { key: BLOG_INDEX_KEY }, select: { content: true } });
      if (stored && isDeepStrictEqual(stored.content, content)) console.log("  /blog/ page text: unchanged.");
      else {
        console.log(`  /blog/ page text: ${stored ? "updated" : "added"}${dryRun ? " (dry run)" : ""}.`);
        if (!dryRun) await db.contentSetting.upsert({ where: { key: BLOG_INDEX_KEY }, create: { key: BLOG_INDEX_KEY, content }, update: { content, updatedById: null, updatedByName: null } });
      }
    },
  };
}

/** public/media/<folder>/* photos → `media` as "Old site photo" rows; the files don't move (decision 10.27). */
async function mediaImporter(): Promise<Importer> {
  const { nameFromFile } = await import("@/features/media/media-admin.schema");
  const { photoKindOf, photoSize } = await import("@/server/media/image-file");

  return {
    name: "Gallery (old site photos)",
    async run(db, dryRun) {
      const root = path.join("public", "media");
      const descriptions = photoDescriptions(path.join("src", "content"));
      const listed = new Set((await db.media.findMany({ select: { url: true } })).map((m) => m.url));
      const rows = [];
      const skipped: string[] = [];
      let unchanged = 0;
      for (const folder of readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()) {
        for (const name of readdirSync(path.join(root, folder)).sort()) {
          const url = `/media/${folder}/${name}`;
          if (listed.has(url)) {
            unchanged++;
            continue;
          }
          const bytes = readFileSync(path.join(root, folder, name));
          // Videos and anything else that isn't a photo are left out (decision 10.31).
          if (!photoKindOf(bytes)) {
            skipped.push(url);
            continue;
          }
          const size = photoSize(bytes);
          rows.push({
            kind: "old_site" as const,
            url,
            fileName: nameFromFile(name),
            alt: descriptions.get(url) ?? "",
            width: size?.width ?? null,
            height: size?.height ?? null,
            bytes: bytes.length,
          });
        }
      }
      if (!dryRun && rows.length) await db.media.createMany({ data: rows, skipDuplicates: true });
      console.log(`  ${rows.length} added, ${unchanged} already listed${dryRun ? " (dry run)" : ""}.`);
      if (skipped.length) console.log(`  Not photos, left out: ${skipped.join(", ")}`);
    },
  };
}

/** The first description each photo has in the content files ({ src, alt }), to start its gallery description. */
function photoDescriptions(dir: string): Map<string, string> {
  const found = new Map<string, string>();
  const walk = (value: unknown) => {
    if (!value || typeof value !== "object") return;
    const { src, alt } = value as { src?: unknown; alt?: unknown };
    if (typeof src === "string" && typeof alt === "string" && alt.trim() && !found.has(src)) found.set(src, alt.trim().slice(0, 300));
    for (const item of Object.values(value)) walk(item);
  };
  for (const file of readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".json")).sort()) {
    walk(JSON.parse(readFileSync(path.join(dir, file), "utf8")));
  }
  return found;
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

/**
 * src/content/attractions/data/*.json → `attractions` (their own records since 16 Dec 2026).
 * Matched by slug like the others: a new one is added (published), a changed one
 * overwritten, an unchanged one left alone. Each must name a destination that exists (in
 * the database or the files), and a stored attraction's destination is never changed: it
 * is fixed after the first save, because its page address contains it.
 */
async function attractionsImporter(): Promise<Importer> {
  const { attractionSchema } = await import("@/content/attractions/schema");

  return {
    name: "Attractions",
    async run(db, dryRun) {
      // 1. Read and check every file first.
      const dir = path.join("src", "content", "attractions", "data");
      const fileDestinations = readdirSync(path.join("src", "content", "destinations", "data")).map((f) => f.replace(/\.json$/, ""));
      const dbDestinations = (await db.destination.findMany({ select: { slug: true } })).map((d) => d.slug);
      const destinations = new Set([...fileDestinations, ...dbDestinations]);
      const plans: { slug: string; destination: string; name: string; content: Record<string, unknown> }[] = [];
      for (const file of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
        const parsed = attractionSchema.safeParse(JSON.parse(readFileSync(path.join(dir, file), "utf8")));
        if (!parsed.success) {
          const first = parsed.error.issues[0];
          throw new Error(`${file} fails the attraction check at "${first?.path.join(".")}": ${first?.message}`);
        }
        if (`${parsed.data.slug}.json` !== file) throw new Error(`${file}: its slug is "${parsed.data.slug}"; the file name must match.`);
        // A file names its destination, or several with the main one.
        if (!parsed.data.destinations.length) parsed.data.destinations = [parsed.data.destination];
        if (!parsed.data.destinations.includes(parsed.data.destination)) throw new Error(`${file}: its main destination must be one of its destinations.`);
        if (!destinations.has(parsed.data.destination)) throw new Error(`${file}: destination "${parsed.data.destination}" doesn't exist.`);
        const { slug, destination, ...content } = parsed.data;
        plans.push({ slug, destination, name: content.name, content });
      }

      // 2. Compare with the database and write.
      const existing = new Map((await db.attraction.findMany({ select: { slug: true, destinationSlug: true, content: true, name: true } })).map((a) => [a.slug, a]));
      for (const p of plans) {
        const stored = existing.get(p.slug);
        if (stored && stored.destinationSlug !== p.destination) {
          throw new Error(`${p.slug}.json: its destination is "${p.destination}", but the stored attraction belongs to "${stored.destinationSlug}", which is fixed.`);
        }
      }
      const counts = { added: 0, updated: 0, unchanged: 0 };
      for (const p of plans) {
        const fileContent = JSON.parse(JSON.stringify(p.content)) as Record<string, unknown>;
        const stored = existing.get(p.slug);
        if (!stored) {
          counts.added++;
          console.log(`  + ${p.slug}  (${p.name}, ${p.destination})`);
          if (!dryRun) await db.attraction.create({ data: { slug: p.slug, destinationSlug: p.destination, status: "published", name: p.name, content: fileContent as object } });
        } else if (!isDeepStrictEqual(stored.content, fileContent) || stored.name !== p.name) {
          counts.updated++;
          console.log(`  ~ ${p.slug}  (${p.name})`);
          if (!dryRun) {
            await db.attraction.update({ where: { slug: p.slug }, data: { content: fileContent as object, name: p.name, updatedById: null, updatedByName: null } });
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
 * src/content/hotels/data/*.json → `hotels` (Admin → Hotels, 16 Dec 2026). Matched by slug
 * like the others: a new one is added (published), a changed one overwritten, an unchanged
 * one left alone. The folder may be empty.
 */
async function hotelsImporter(): Promise<Importer> {
  const { hotelSchema } = await import("@/content/hotels/schema");

  return {
    name: "Hotels",
    async run(db, dryRun) {
      // 1. Read and check every file first.
      const dir = path.join("src", "content", "hotels", "data");
      const plans: { slug: string; name: string; place: string; content: Record<string, unknown> }[] = [];
      for (const file of existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")).sort() : []) {
        const parsed = hotelSchema.safeParse(JSON.parse(readFileSync(path.join(dir, file), "utf8")));
        if (!parsed.success) {
          const first = parsed.error.issues[0];
          throw new Error(`${file} fails the hotel check at "${first?.path.join(".")}": ${first?.message}`);
        }
        if (`${parsed.data.slug}.json` !== file) throw new Error(`${file}: its slug is "${parsed.data.slug}"; the file name must match.`);
        const { slug, ...content } = parsed.data;
        plans.push({ slug, name: content.name, place: content.place, content });
      }

      // 2. Compare with the database and write.
      const existing = new Map((await db.hotel.findMany({ select: { slug: true, content: true, name: true, place: true } })).map((h) => [h.slug, h]));
      const counts = { added: 0, updated: 0, unchanged: 0 };
      for (const p of plans) {
        const fileContent = JSON.parse(JSON.stringify(p.content)) as Record<string, unknown>;
        const stored = existing.get(p.slug);
        if (!stored) {
          counts.added++;
          console.log(`  + ${p.slug}  (${p.name}, ${p.place})`);
          if (!dryRun) await db.hotel.create({ data: { slug: p.slug, status: "published", name: p.name, place: p.place, content: fileContent as object } });
        } else if (!isDeepStrictEqual(stored.content, fileContent) || stored.name !== p.name || stored.place !== p.place) {
          counts.updated++;
          console.log(`  ~ ${p.slug}  (${p.name})`);
          if (!dryRun) {
            await db.hotel.update({ where: { slug: p.slug }, data: { content: fileContent as object, name: p.name, place: p.place, updatedById: null, updatedByName: null } });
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
 * src/content/destinations/data/*.json → `destinations`. Each destination still holds a copy
 * of its attractions until the separate attractions work is deployed (TODO.md); the
 * attractions' own records come from src/content/attractions/data/ (`attractionsImporter`).
 */
async function destinationsImporter(): Promise<Importer> {
  const { destinationSchema } = await import("@/content/destinations/schema");
  const { checkDestinationReferences } = await import("@/features/destinations/server/destination-references");

  return {
    name: "Destinations",
    async run(db, dryRun) {
      // Pages a destination may link to: /cars/ pages, in the database or in the files (so a
      // dry run on an empty database still passes). Drafts count. Tours and experiences tick
      // their own destinations, so a destination doesn't name them.
      const fileCabs = (JSON.parse(readFileSync(path.join("src", "content", "cabs", "index.json"), "utf8")) as { slugs: string[] }).slugs;
      const dbCabs = (await db.cabPage.findMany({ select: { slug: true } })).map((c) => c.slug);
      const known = { cabs: new Set([...fileCabs, ...dbCabs]) };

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
 *   (src/content/pages), for the tours those pages show. A file that has its own "card"
 *   (copied back from the admin: star rating, photo, icons, route, write-up) keeps it.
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
          // A file with its own "card" (edited in the admin, copied back on 14 Dec 2026: the
          // typed star rating and any changed photo or icons) keeps it; others get it built.
          card: (old.card as Record<string, unknown> | undefined) ?? {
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
  type OldPage = { slug: string; url: string; seo: { title: string; description: string; canonical: string }; heroImage: string | null; cardFare?: number; cabType?: string; destinations?: string[]; cabTypes?: string[]; features?: unknown; blocks: OldBlock[] };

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
      ...(old.cardFare !== undefined && { cardFare: old.cardFare }),
      ...(old.cabType !== undefined && { cabType: old.cabType }),
      // Where it shows and its trip types (Admin, 17 Dec 2026).
      ...(old.destinations !== undefined && { destinations: old.destinations }),
      ...(old.cabTypes !== undefined && { cabTypes: old.cabTypes }),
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
 * src/content/cab-booking/data.json → the cab fare tables, taxi packages, service
 * areas, the booking settings and terms, and each cab page's booking box setting.
 * The data file's phone and WhatsApp numbers are not copied (the site settings hold them).
 * Run after `cabs`, which makes the cab pages.
 */
async function faresImporter(): Promise<Importer> {
  const { catalogSchema, bookingSettingsSchema, cabTermsSchema, taxiPackageContentSchema, CAB_FARE_SETTING_KEYS } = await import("@/content/cab-booking/schema");
  const { areaOfPlace, norm, pairKey } = await import("@/features/cab-booking/rules");

  return {
    name: "Cab fares and taxi packages",
    async run(db, dryRun) {
      // 1. Check everything before writing anything.
      const data = catalogSchema.parse(JSON.parse(readFileSync(path.join("src", "content", "cab-booking", "data.json"), "utf8")));
      const twice = (what: string, keys: string[]) => {
        const dupes = keys.filter((k, i) => keys.indexOf(k) !== i);
        if (dupes.length) throw new Error(`data.json lists the same ${what} twice: ${[...new Set(dupes)].join(", ")}`);
      };
      twice("cab type", data.vehicles.map((v) => v.id));
      twice("route", data.routes.map((r) => pairKey(r.from, r.to)));
      twice("route id", data.routes.map((r) => r.id));
      twice("airport transfer", data.transfers.map((t) => pairKey(t.airport, t.area)));
      twice("transfer id", data.transfers.map((t) => t.id));
      twice("hourly slab", data.hourly.map((h) => h.id));
      twice("package", data.packages.map((p) => p.slug));
      twice("service area", data.areas.map((a) => norm(a.name)));
      twice("city in a service area", data.areas.flatMap((a) => a.cities.map(norm)));
      for (const r of [...data.routes, ...data.transfers, ...data.hourly]) twice(`cab in the fares of ${r.id}`, r.fares.map((f) => f.vehicle));
      for (const p of data.packages) twice(`cab in the prices of ${p.slug}`, p.prices.map((f) => f.vehicle));
      const cabs = new Set(data.vehicles.map((v) => v.id));
      for (const a of data.areas) {
        const unknown = Object.keys(a.stock).filter((v) => !cabs.has(v));
        if (unknown.length) throw new Error(`Service area ${a.name} has stock for unknown cabs: ${unknown.join(", ")}`);
      }
      // Every place a cab picks up from must be in a service area, so its stock is limited.
      const pickups = [
        ...data.routes.map((r) => r.from),
        ...data.transfers.flatMap((t) => [t.airport, t.area]),
        ...data.hourly.map((h) => h.city),
        ...data.packages.map((p) => p.start),
      ];
      const outside = [...new Set(pickups.filter((c) => !areaOfPlace(data.areas, c)))];
      if (outside.length) throw new Error(`These pickup places are in no service area: ${outside.join(", ")}`);
      const cabPages = new Map((await db.cabPage.findMany({ select: { slug: true, bookingPrefill: true } })).map((p) => [p.slug, p.bookingPrefill]));
      const missing = [...data.routes.flatMap((r) => (r.page ? [r.page] : [])), ...Object.keys(data.pagePrefill)].filter((slug) => !cabPages.has(slug));
      // A dry run on a new database has no cab pages yet; a real run imports them first.
      if (missing.length && !dryRun) throw new Error(`These cab pages are not in the database (import cabs first): ${missing.join(", ")}`);

      /** Plain data, so a record from the file and one from the database compare equal. */
      const plain = <T>(v: T) => JSON.parse(JSON.stringify(v)) as T;
      const byCab = <T extends { vehicle: string }>(rows: T[]) => [...rows].sort((a, b) => a.vehicle.localeCompare(b.vehicle));

      /** Add, update or leave each record, matched by `key`; report records only the database has. */
      async function sync<T extends object>(what: string, file: Map<string, T>, stored: Map<string, T>, add: (key: string, v: T) => Promise<unknown>, update: (key: string, v: T) => Promise<unknown>) {
        const counts = { added: 0, updated: 0, unchanged: 0 };
        for (const [key, value] of file) {
          const old = stored.get(key);
          const state = !old ? "added" : isDeepStrictEqual(plain(old), plain(value)) ? "unchanged" : "updated";
          counts[state]++;
          if (state !== "unchanged") console.log(`  ${state === "added" ? "+" : "~"} ${what}: ${key}`);
          if (!dryRun && state === "added") await add(key, value);
          if (!dryRun && state === "updated") await update(key, value);
        }
        console.log(`  ${what}: ${counts.added} added, ${counts.updated} updated, ${counts.unchanged} unchanged${dryRun ? " (dry run)" : ""}.`);
        const extra = [...stored.keys()].filter((k) => !file.has(k));
        if (extra.length) console.log(`  ${what} in the database but not in the file (left as they are): ${extra.join(", ")}`);
      }
      const saved = { updatedById: null, updatedByName: null };

      // 2. Cab types first: every fare points at one.
      const storedCabs = await db.cabVehicle.findMany();
      await sync(
        "Cab types",
        new Map(data.vehicles.map(({ id, order, image, ...v }) => [id, { ...v, image: image ?? null, sortOrder: order }])),
        new Map(storedCabs.map((v) => [v.key, { name: v.name, category: v.category, seats: v.seats, ac: v.ac, extraKm: v.extraKm, extraHour: v.extraHour, waiting: v.waiting, perExtraDay: v.perExtraDay, shape: v.shape, image: v.image, sortOrder: v.sortOrder }])),
        (key, v) => db.cabVehicle.create({ data: { key, ...v } as never }),
        (key, v) => db.cabVehicle.update({ where: { key }, data: { ...v, ...saved } }),
      );
      const allCabs = await db.cabVehicle.findMany({ select: { id: true, key: true } });
      const cabId = new Map(allCabs.map((v) => [v.key, v.id]));
      const cabKey = new Map(allCabs.map((v) => [v.id, v.key]));
      /** In a dry run on a new database the cabs don't exist yet; nothing is written then. */
      const withIds = <T extends { vehicle: string }>(rows: T[]) => rows.map(({ vehicle, ...r }) => ({ ...r, vehicleId: cabId.get(vehicle)! }));

      // 3. Outstation routes.
      const routeFare = (vehicle: string, f: { oneWay: number; round?: number | null; perExtraDay?: number | null; perDay?: number[] }) => ({ vehicle, oneWay: f.oneWay, round: f.round ?? null, perExtraDay: f.perExtraDay ?? null, perDay: f.perDay ?? [] });
      const storedRoutes = await db.cabRoute.findMany({ include: { fares: true } });
      const fileRoutes = new Map(
        data.routes.map((r, i) => [r.id, { fromCity: r.from, toCity: r.to, pairKey: pairKey(r.from, r.to), distanceKm: r.distanceKm, duration: r.duration, pageSlug: r.page ?? null, destinations: r.destinations, roundDays: r.roundDays, sortOrder: i, fares: byCab(r.fares.map((f) => routeFare(f.vehicle, f))) }]),
      );
      await sync(
        "Routes",
        fileRoutes,
        new Map(storedRoutes.map((r) => [r.key, { fromCity: r.fromCity, toCity: r.toCity, pairKey: r.pairKey, distanceKm: r.distanceKm, duration: r.duration, pageSlug: r.pageSlug, destinations: r.destinations, roundDays: r.roundDays, sortOrder: r.sortOrder, fares: byCab(r.fares.map((f) => routeFare(cabKey.get(f.vehicleId)!, f))) }])),
        (key, { fares, ...r }) => db.cabRoute.create({ data: { key, ...r, fares: { create: withIds(fares) } } }),
        (key, { fares, ...r }) => db.cabRoute.update({ where: { key }, data: { ...r, ...saved, fares: { deleteMany: {}, create: withIds(fares) } } }),
      );

      // 4. Airport transfers.
      const transferFare = (vehicle: string, f: { pickup?: number | null; drop?: number | null }) => ({ vehicle, pickup: f.pickup ?? null, drop: f.drop ?? null });
      const storedTransfers = await db.cabTransfer.findMany({ include: { fares: true } });
      await sync(
        "Airport transfers",
        new Map(data.transfers.map((t, i) => [t.id, { airport: t.airport, area: t.area, pairKey: pairKey(t.airport, t.area), distanceKm: t.distanceKm, duration: t.duration, destinations: t.destinations, sortOrder: i, fares: byCab(t.fares.map((f) => transferFare(f.vehicle, f))) }])),
        new Map(storedTransfers.map((t) => [t.key, { airport: t.airport, area: t.area, pairKey: t.pairKey, distanceKm: t.distanceKm, duration: t.duration, destinations: t.destinations, sortOrder: t.sortOrder, fares: byCab(t.fares.map((f) => transferFare(cabKey.get(f.vehicleId)!, f))) }])),
        (key, { fares, ...t }) => db.cabTransfer.create({ data: { key, ...t, fares: { create: withIds(fares) } } }),
        (key, { fares, ...t }) => db.cabTransfer.update({ where: { key }, data: { ...t, ...saved, fares: { deleteMany: {}, create: withIds(fares) } } }),
      );

      // 5. Hourly slabs.
      const storedSlabs = await db.cabHourlySlab.findMany({ include: { fares: true } });
      await sync(
        "Hourly slabs",
        new Map(data.hourly.map((h, i) => [h.id, { city: h.city, destinations: h.destinations, hours: h.hours, km: h.km, sortOrder: i, fares: byCab(h.fares) }])),
        new Map(storedSlabs.map((h) => [h.key, { city: h.city, destinations: h.destinations, hours: h.hours, km: h.km, sortOrder: h.sortOrder, fares: byCab(h.fares.map((f) => ({ vehicle: cabKey.get(f.vehicleId)!, fare: f.fare }))) }])),
        (key, { fares, ...h }) => db.cabHourlySlab.create({ data: { key, ...h, fares: { create: withIds(fares) } } }),
        (key, { fares, ...h }) => db.cabHourlySlab.update({ where: { key }, data: { ...h, ...saved, fares: { deleteMany: {}, create: withIds(fares) } } }),
      );

      // 6. Taxi packages. New ones are published; an existing one keeps its status.
      const storedPackages = await db.taxiPackage.findMany({ include: { prices: true } });
      await sync(
        "Taxi packages",
        new Map(
          data.packages.map(({ slug, prices, ...content }, i) => {
            const checked = plain(taxiPackageContentSchema.parse(content));
            return [slug, { title: checked.title, content: checked, sortOrder: i, prices: byCab(prices) }];
          }),
        ),
        new Map(storedPackages.map((p) => [p.slug, { title: p.title, content: p.content as ReturnType<typeof taxiPackageContentSchema.parse>, sortOrder: p.sortOrder, prices: byCab(p.prices.map((f) => ({ vehicle: cabKey.get(f.vehicleId)!, price: f.price }))) }])),
        (slug, { prices, ...p }) => db.taxiPackage.create({ data: { slug, status: "published", ...p, prices: { create: withIds(prices) } } }),
        (slug, { prices, ...p }) => db.taxiPackage.update({ where: { slug }, data: { ...p, ...saved, prices: { deleteMany: {}, create: withIds(prices) } } }),
      );

      // 7. Service areas and their stock.
      const storedAreas = await db.cabServiceArea.findMany({ include: { stock: true } });
      await sync(
        "Service areas",
        new Map(data.areas.map((a, i) => [a.name, { cities: a.cities, sortOrder: i, stock: byCab(Object.entries(a.stock).map(([vehicle, count]) => ({ vehicle, count }))) }])),
        new Map(storedAreas.map((a) => [a.name, { cities: a.cities, sortOrder: a.sortOrder, stock: byCab(a.stock.map((s) => ({ vehicle: cabKey.get(s.vehicleId)!, count: s.count }))) }])),
        (name, { stock, ...a }) => db.cabServiceArea.create({ data: { name, ...a, stock: { create: withIds(stock) } } }),
        (name, { stock, ...a }) => db.cabServiceArea.update({ where: { name }, data: { ...a, ...saved, stock: { deleteMany: {}, create: withIds(stock) } } }),
      );

      // 8. Booking settings and terms: one record each.
      const records = new Map<string, object>([
        [CAB_FARE_SETTING_KEYS.booking, plain(bookingSettingsSchema.parse(data.settings))],
        [CAB_FARE_SETTING_KEYS.terms, plain(cabTermsSchema.parse(data.terms))],
      ]);
      const storedRecords = await db.contentSetting.findMany({ where: { key: { in: [...records.keys()] } } });
      await sync(
        "Booking settings and terms",
        records,
        new Map(storedRecords.map((s) => [s.key, s.content as object])),
        (key, content) => db.contentSetting.create({ data: { key, content } }),
        (key, content) => db.contentSetting.update({ where: { key }, data: { content, ...saved } }),
      );

      // 9. How the booking box opens on cab pages that are not outstation routes.
      await sync(
        "Cab page booking box",
        new Map(Object.entries(data.pagePrefill)),
        new Map([...cabPages].flatMap(([slug, v]) => (v ? [[slug, v as (typeof data.pagePrefill)[string]] as const] : []))),
        (slug, bookingPrefill) => db.cabPage.update({ where: { slug }, data: { bookingPrefill } }),
        (slug, bookingPrefill) => db.cabPage.update({ where: { slug }, data: { bookingPrefill } }),
      );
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
  const { blocksToDoc } = await import("@/content/pages/to-body");
  const { isMovedCategory, legacyPageCategory, LOCKED_TAXI_PATHS, pageRank } = await import("@/content/pages/categories");
  const { defaultHomeCardRows } = await import("@/content/settings/defaults");
  const { homeTicksFor } = await import("@/content/settings/home-rows");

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
      // The line was taken out of the page on 20 Dec 2026 (the taxi page rework): none is fine now.
      if (linked > 1) throw new Error(`${file}: expected at most one "Get Instant Fare" line, found ${linked}.`);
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
      // Company and legal pages are written in the Word-style editor (decision 10.35).
      ...(category === "company" || category === "legal" ? { blocks: [], body: blocksToDoc(blocks as never) } : { blocks }),
      ...(lastUpdated && { lastUpdated }),
      // The home page rows it is on, worked out from the old home page (decided 15 Dec 2026).
      ...homeOf(entry.url, category, title, (old.hero as { src?: string } | null)?.src ?? null),
    };
  }

  /** A page's home-row ticks, from the old home page's rows (src/content/settings/defaults.ts). */
  function homeOf(url: string, category: string, title: string, heroSrc: string | null): { home?: unknown } {
    const ticks = homeTicksFor({ path: url, category, title, heroSrc }, defaultHomeCardRows);
    if (ticks?.conflict) console.log(`  (${url}: two home rows show it with different card titles or photos; the first is kept)`);
    return ticks ? { home: ticks.home } : {};
  }

  return {
    name: "Pages (old-site pages that moved into the database)",
    async run(db, dryRun) {
      // 1. Read, convert and check every moved page first.
      const moved = readPageIndex().flatMap((entry) => {
        const category = legacyPageCategory(entry.url, entry.template);
        return category && isMovedCategory(category) ? [{ entry, category }] : [];
      });
      const ordered = moved.map((m, i) => ({ ...m, i })).sort((a, b) => pageRank(a.entry.url) - pageRank(b.entry.url) || a.i - b.i);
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
      if (onlyPages) {
        const unknownPages = onlyPages.filter((want) => !pages.some((p) => p.path === want));
        if (unknownPages.length) throw new Error(`No moved page at ${unknownPages.join(", ")}. Give the address with slashes, e.g. /meghalaya-tour-packages/.`);
        pages.splice(0, pages.length, ...pages.filter((p) => onlyPages!.includes(p.path)));
      }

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
      const extra = onlyPages ? [] : [...existing.keys()].filter((p) => !pages.some((page) => page.path === p));
      console.log(`  ${counts.added} added, ${counts.updated} updated, ${counts.unchanged} unchanged${dryRun ? " (dry run)" : ""}.`);
      if (extra.length) console.log(`  In the database but not in the files (left as they are): ${extra.join(", ")}`);
    },
  };
}

main().catch((error: unknown) => {
  console.error(`\nImport stopped: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
