/**
 * One-off switch to the old site's photo addresses (dev/HANDOFF-images.md, 19 Dec 2026): every
 * `/media/<cabs|home|pages|tours>/<name>` becomes the address the photo had on the WordPress
 * site, `/wp-content/uploads/YYYY/MM/<name>`, so Google Images keeps ranking it. The server
 * serves the old uploads folder at those addresses (nginx); the pages show them as they are
 * (src/ui/upload-photos.ts).
 *
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-old-photo-addresses.ts
 *       reports what would change in the files and the database; changes nothing
 *   ... --files    changes the repo's files (src/**: content JSON and the few addresses in code)
 *   ... --db       changes this database: 10 tables' content and the Gallery's addresses
 *
 * --db only right after the new code is deployed: the site already running reads the same
 * database, and its older code can't show photos at these addresses (TODO.md). It writes a
 * backup of every row it changes to .switch-backups/ first, and keeps each row's "last saved".
 *
 * Each photo's old address is found by its file name in dev/old-image-urls.txt (the old site's
 * uploads, 1,580 addresses). Two names were uploaded twice; their address was picked by
 * matching the file byte for byte (user's decision, 19 Dec 2026): see OVERRIDES. A name with
 * no address (our own video and its poster) keeps its /media address. Running it again
 * changes nothing.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

const MEDIA_DIR = path.join("public", "media");
const OLD_LIST = path.join("dev", "old-image-urls.txt");
const PHOTO_DIRS = ["cabs", "home", "pages", "tours"];
/** Uploaded twice on the old site: the copy whose file is byte-identical to ours. */
const OVERRIDES: Record<string, string> = {
  "kajaawa-logo.png": "/wp-content/uploads/2022/03/kajaawa-logo.png",
  "double-decker-living-root-bridge-1-kaga.jpg": "/wp-content/uploads/2022/05/double-decker-living-root-bridge-1-kaga.jpg",
};
/** Any /media photo address inside a text (JSON, HTML in a blog post, code). */
const MEDIA_ADDRESS = new RegExp(`/media/(?:${PHOTO_DIRS.join("|")})/[^"'\\s)<>?#\\\\]+`, "g");
/** Tables whose `content` holds photo addresses (found 19 Dec 2026), plus the Gallery's own list. */
const CONTENT_TABLES = ["tours", "experiences", "destinations", "attractions", "pages", "cab_pages", "taxi_packages", "blog_posts", "content_settings"];
/** Repo files not to touch: the old-address list (old address → /media, for npm run dev) and the size list. */
const SKIP_FILES = new Set([path.join("src", "content", "old-photo-files.json"), path.join("src", "content", "upload-sizes.json")].map((p) => path.resolve(p)));

/** `/media/home/x.jpg` → `/wp-content/uploads/2022/03/x.jpg`, for every photo with exactly one old address. */
function buildMap(): { map: Map<string, string>; unmatched: string[]; ambiguous: string[]; byName: Map<string, string[]>; byLowerName: Map<string, string[]> } {
  const byName = new Map<string, string[]>();
  const byLowerName = new Map<string, string[]>();
  for (const line of readFileSync(OLD_LIST, "utf8").split(/\r?\n/)) {
    const address = line.trim();
    if (!address.startsWith("/wp-content/uploads/")) continue;
    const name = address.slice(address.lastIndexOf("/") + 1);
    byName.set(name, [...(byName.get(name) ?? []), address]);
    byLowerName.set(name.toLowerCase(), [...(byLowerName.get(name.toLowerCase()) ?? []), address]);
  }
  const map = new Map<string, string>();
  const unmatched: string[] = [];
  const ambiguous: string[] = [];
  for (const dir of PHOTO_DIRS) {
    const folder = path.join(MEDIA_DIR, dir);
    if (!existsSync(folder)) continue;
    for (const name of readdirSync(folder).sort()) {
      if (!statSync(path.join(folder, name)).isFile()) continue;
      const media = `/media/${dir}/${name}`;
      const found = OVERRIDES[name] ? [OVERRIDES[name]] : (byName.get(name) ?? []);
      if (found.length === 1) map.set(media, found[0]!);
      else if (found.length > 1) ambiguous.push(`${media} → ${found.join(", ")}`);
      else unmatched.push(media);
    }
  }
  return { map, unmatched, ambiguous, byName, byLowerName };
}

/**
 * Content that names a photo with other capital letters than our file ("Kaziranga-National-Park"
 * for "Kaziranga-national-park"): fine on Windows, missing on the Linux server. Those get the old
 * address with exactly that name, else the only one that matches ignoring capitals; none or
 * several: kept as they are, and listed.
 */
function addByName(map: Map<string, string>, addresses: Set<string>, byName: Map<string, string[]>, byLowerName: Map<string, string[]>): string[] {
  const found: string[] = [];
  for (const address of [...addresses].sort()) {
    if (map.has(address)) continue;
    const name = address.slice(address.lastIndexOf("/") + 1);
    const exact = byName.get(name) ?? [];
    const loose = byLowerName.get(name.toLowerCase()) ?? [];
    const old = exact.length === 1 ? exact[0] : exact.length === 0 && loose.length === 1 ? loose[0] : undefined;
    if (old) {
      map.set(address, old);
      found.push(`${address} → ${old}`);
    }
  }
  return found;
}

/** The text with every known /media address replaced; `left` collects addresses with no old one. */
function rewrite(text: string, map: Map<string, string>, left: Set<string>): { text: string; count: number } {
  let count = 0;
  const next = text.replace(MEDIA_ADDRESS, (address) => {
    const old = map.get(address);
    if (!old) {
      left.add(address);
      return address;
    }
    count++;
    return old;
  });
  return { text: next, count };
}

/** Every content JSON and code file under src/ that may hold photo addresses (not the generated Prisma client). */
function repoFiles(): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== "generated" && entry.name !== "node_modules") walk(full);
      } else if (/\.(json|ts|tsx)$/.test(entry.name) && !SKIP_FILES.has(path.resolve(full))) out.push(full);
    }
  };
  walk("src");
  return out.sort();
}

async function main(): Promise<void> {
  const writeFiles = process.argv.includes("--files");
  const writeDb = process.argv.includes("--db");
  const { map, unmatched, ambiguous, byName, byLowerName } = buildMap();
  console.log(`Photos: ${map.size} get their old address; ${unmatched.length} have none, ${ambiguous.length} have several.`);
  for (const m of unmatched) console.log(`  no old address (kept): ${m}`);
  for (const m of ambiguous) console.log(`  several old addresses (kept, choose by hand): ${m}`);
  if (ambiguous.length) throw new Error("Some photos match several old addresses: add them to OVERRIDES first.");
  const left = new Set<string>();

  // Addresses named in the content with no file of that exact name here: matched by name (see addByName).
  const named = new Set<string>();
  const collect = (text: string) => {
    for (const m of text.matchAll(MEDIA_ADDRESS)) named.add(m[0]);
  };
  for (const file of repoFiles()) collect(readFileSync(file, "utf8"));
  const { getDb } = await import("@/server/db/prisma");
  const db = getDb();
  for (const table of CONTENT_TABLES) {
    const rows = await db.$queryRawUnsafe<{ content: unknown }[]>(`select content from "${table}" where content::text like '%/media/%'`);
    for (const row of rows) collect(JSON.stringify(row.content));
  }
  for (const line of addByName(map, named, byName, byLowerName)) console.log(`  matched by name (no file with these exact letters here): ${line}`);

  // ── Repo files ──────────────────────────────────────────────────────────────
  let fileCount = 0;
  let fileAddresses = 0;
  for (const file of repoFiles()) {
    const before = readFileSync(file, "utf8");
    const { text, count } = rewrite(before, map, left);
    if (!count) continue;
    if (file.endsWith(".json")) JSON.parse(text); // still valid JSON
    fileCount++;
    fileAddresses += count;
    if (writeFiles) writeFileSync(file, text);
  }
  console.log(`Files: ${fileAddresses} addresses in ${fileCount} files${writeFiles ? " changed" : " would change (add --files)"}.`);

  // ── Database ────────────────────────────────────────────────────────────────
  const backup: Record<string, { id: string; before: unknown }[]> = {};
  const changes: { table: string; id: string; content: unknown }[] = [];
  let dbAddresses = 0;
  for (const table of CONTENT_TABLES) {
    const rows = await db.$queryRawUnsafe<{ id: string; content: unknown }[]>(`select id::text as id, content from "${table}" where content::text like '%/media/%'`);
    for (const row of rows) {
      const { text, count } = rewrite(JSON.stringify(row.content), map, left);
      if (!count) continue;
      dbAddresses += count;
      changes.push({ table, id: row.id, content: JSON.parse(text) });
      (backup[table] ??= []).push({ id: row.id, before: row.content });
    }
  }
  const media = await db.$queryRawUnsafe<{ id: string; url: string }[]>(`select id::text as id, url from media where url like '/media/%'`);
  const mediaChanges = media.flatMap((m) => {
    const old = map.get(m.url);
    return old ? [{ id: m.id, from: m.url, to: old }] : [];
  });
  for (const t of CONTENT_TABLES) {
    const n = changes.filter((c) => c.table === t).length;
    if (n) console.log(`  ${t}: ${n} rows`);
  }
  console.log(`Database: ${dbAddresses} addresses in ${changes.length} rows, and ${mediaChanges.length} Gallery photos${writeDb ? "" : " would change (add --db, only right after deploy)"}.`);

  if (writeDb && (changes.length || mediaChanges.length)) {
    mkdirSync(".switch-backups", { recursive: true });
    const file = path.join(".switch-backups", `old-photo-addresses-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
    writeFileSync(file, JSON.stringify({ content: backup, media: mediaChanges }, null, 1));
    console.log(`Backup of the rows before the change: ${file}`);
    // Plain updates, so each row keeps its "last saved" (updated_at); all or nothing. One
    // statement per table (all its rows at once), so the whole change is a few round trips
    // to the database: one per row took over Prisma's 5-second limit (21 Dec 2026).
    await db.$transaction(
      async (tx) => {
        for (const table of CONTENT_TABLES) {
          const rows = changes.filter((c) => c.table === table);
          if (!rows.length) continue;
          const done = await tx.$executeRawUnsafe(
            `update "${table}" as t set content = v.content::jsonb from unnest($1::text[], $2::text[]) as v(id, content) where t.id::text = v.id`,
            rows.map((r) => r.id),
            rows.map((r) => JSON.stringify(r.content)),
          );
          if (done !== rows.length) throw new Error(`${table}: changed ${done} rows, expected ${rows.length}. Nothing was changed.`);
        }
        if (mediaChanges.length) {
          const done = await tx.$executeRawUnsafe(
            `update media as m set url = v.url from unnest($1::text[], $2::text[]) as v(id, url) where m.id::text = v.id`,
            mediaChanges.map((m) => m.id),
            mediaChanges.map((m) => m.to),
          );
          if (done !== mediaChanges.length) throw new Error(`media: changed ${done} rows, expected ${mediaChanges.length}. Nothing was changed.`);
        }
      },
      { maxWait: 20_000, timeout: 120_000 },
    );
    console.log("Database changed. Restart npm run dev (cached pages keep the old addresses until then).");
  }

  if (left.size) {
    console.log(`Addresses left as they are (no old address): ${left.size}`);
    for (const a of [...left].sort()) console.log(`  ${a}`);
  }
}

main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
