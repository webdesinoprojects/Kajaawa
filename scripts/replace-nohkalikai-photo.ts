/**
 * One-off (client request, 28 Dec 2026): the old, dark Nohkalikai Falls photo is replaced by the
 * newer one everywhere in the content. Where a tour's gallery already has the newer one, the old
 * one is taken out instead, so it doesn't show twice.
 *
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/replace-nohkalikai-photo.ts
 *       lists every change; changes nothing
 *   ... --db                 makes the changes, after writing a backup to .switch-backups/
 *   ... --undo <backup>      puts back what that run changed, except rows edited since then
 *
 * It works on the database in .env.local / .env (its host is printed first). Descriptions and
 * each row's "last saved" stay as they are. Running it again changes nothing. The live site shows
 * it within about an hour: its stored pages keep the old photo until they are made again (a restart
 * doesn't clear them; saving a change to a page in the admin does, for the pages of that kind). The
 * photo's file and its Gallery entry are not touched; delete those only once every page has changed.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

const OLD = "/wp-content/uploads/2022/01/Nohkalikai-Falls-1-";
const NEW = "/wp-content/uploads/2022/03/Nohkalikai-Falls-1-kaga";
const NEW_PHOTO = `${NEW}.jpg`;
/** The old photo's address, full size or a smaller copy ("…-1--300x185.jpg"). */
const OLD_ADDRESS = /\/wp-content\/uploads\/2022\/01\/Nohkalikai-Falls-1-(-\d+x\d+)?\.jpg/g;
/** The smaller copies the newer photo has too; any other size becomes the full photo. */
const NEW_SIZES = new Set(["-150x150", "-300x185", "-768x473"]);
const TABLES = ["tours", "experiences", "destinations", "attractions", "pages", "cab_pages", "taxi_packages", "blog_posts", "content_settings"];

type Row = { id: string; name: string; content: unknown };
type Change = { table: string; id: string; name: string; before: unknown; after: unknown };

const replaceIn = (text: string) => text.replace(OLD_ADDRESS, (_, size?: string) => `${NEW}${size && NEW_SIZES.has(size) ? size : ""}.jpg`);
const hasOld = (text: string) => text.search(OLD_ADDRESS) >= 0;
const srcOf = (item: unknown) => (item && typeof item === "object" && "src" in item && typeof item.src === "string" ? item.src : "");

/** A copy with the photo replaced; `log` gets one line per change. */
function change(value: unknown, at: string, log: string[]): unknown {
  if (typeof value === "string") {
    if (!hasOld(value)) return value;
    log.push(`${at}: replaced`);
    return replaceIn(value);
  }
  if (Array.isArray(value)) {
    // One photo of a gallery each time: the newer one is there already, or was put there just now.
    const gallery = at.endsWith("gallery");
    let hasNew = gallery && value.some((item) => srcOf(item) === NEW_PHOTO);
    return value.flatMap((item, i) => {
      const where = `${at}.${i + 1}`;
      if (gallery && hasOld(srcOf(item))) {
        if (hasNew) {
          log.push(`${where}: taken out (the newer photo is in this gallery already)`);
          return [];
        }
        hasNew = true;
      }
      return [change(item, where, log)];
    });
  }
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, change(v, at ? `${at}.${key}` : key, log)]));
  return value;
}

/** Writes `to` over `from`, only where the row still is exactly `from`. Returns the ids changed. */
async function write(rows: { table: string; id: string; from: unknown; to: unknown }[], all: boolean): Promise<Set<string>> {
  const { getDb } = await import("@/server/db/prisma");
  return getDb().$transaction(
    async (tx) => {
      const done = new Set<string>();
      for (const table of TABLES) {
        const own = rows.filter((r) => r.table === table);
        if (!own.length) continue;
        const changed = await tx.$queryRawUnsafe<{ id: string }[]>(
          `update "${table}" as t set content = v.to_content::jsonb from unnest($1::text[], $2::text[], $3::text[]) as v(id, from_content, to_content)
           where t.id::text = v.id and t.content = v.from_content::jsonb returning t.id::text as id`,
          own.map((r) => r.id),
          own.map((r) => JSON.stringify(r.from)),
          own.map((r) => JSON.stringify(r.to)),
        );
        if (all && changed.length !== own.length) throw new Error(`${table}: someone saved a row just now. Nothing was changed; run it again.`);
        for (const r of changed) done.add(r.id);
      }
      return done;
    },
    { maxWait: 20_000, timeout: 120_000 },
  );
}

async function undo(file: string): Promise<void> {
  const { changes } = JSON.parse(readFileSync(file, "utf8")) as { changes: Change[] };
  const done = await write(changes.map((c) => ({ table: c.table, id: c.id, from: c.after, to: c.before })), false);
  console.log(`Put back: ${done.size} of ${changes.length} rows.`);
  for (const c of changes) if (!done.has(c.id)) console.log(`  left as it is (edited since, or put back already): ${c.table} ${c.name}`);
}

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  console.log(`Database: ${new URL(url).hostname}\n`);

  const undoAt = process.argv.indexOf("--undo");
  if (undoAt >= 0) {
    const file = process.argv[undoAt + 1];
    if (!file || !existsSync(file)) throw new Error("Give the backup file after --undo.");
    return undo(file);
  }

  const { getDb } = await import("@/server/db/prisma");
  const db = getDb();
  const changes: Change[] = [];
  for (const table of TABLES) {
    const rows = await db.$queryRawUnsafe<Row[]>(
      `select x.id::text as id, coalesce(to_jsonb(x)->>'path', to_jsonb(x)->>'slug', to_jsonb(x)->>'key', '') as name, x.content from "${table}" x where x.content::text like $1 order by 2`,
      `%${OLD}%`,
    );
    for (const row of rows) {
      const log: string[] = [];
      const after = change(row.content, "", log);
      if (!log.length) continue;
      changes.push({ table, id: row.id, name: row.name, before: row.content, after });
      console.log(`${table} ${row.name}`);
      for (const line of log) console.log(`    ${line}`);
    }
  }
  console.log(`\n${changes.length} rows ${process.argv.includes("--db") ? "to change" : "would change (add --db to do it)"}.`);
  if (!process.argv.includes("--db") || !changes.length) return;

  mkdirSync(".switch-backups", { recursive: true });
  const file = path.join(".switch-backups", `nohkalikai-photo-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  writeFileSync(file, JSON.stringify({ changes }, null, 1));
  console.log(`Backup: ${file}`);
  const done = await write(changes.map((c) => ({ table: c.table, id: c.id, from: c.before, to: c.after })), true);
  console.log(`Changed ${done.size} rows. The live site shows it within about an hour.`);
}

main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
