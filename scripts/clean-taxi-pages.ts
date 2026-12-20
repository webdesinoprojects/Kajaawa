/**
 * One-off clean-up of the three old-site taxi pages (client request, 20 Dec 2026):
 * /shillong-taxi/, /shillong-airport-taxi/ and /shillong-sightseeing-taxi/.
 *
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/clean-taxi-pages.ts --dry-run
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/clean-taxi-pages.ts
 *
 * In each page's text (the database copy, admin edits included, and the repo's JSON copy):
 * - decorative emojis go (📞 ✔️ ➜ 📋 💰 ✅ ⚠️ ❌ ✈️ 🚗 🛡️ …); one between two phrases becomes
 *   " · " ("24/7 Taxi Service · Verified Local Drivers"). The review stars (★) and ₹ stay;
 * - the old site's leftovers go: paragraphs left empty (an icon on its own) and the dead
 *   slider arrows (❮ ❯);
 * - the booking steps written as "Call / Email Us ➜ Get Fare Details ➜ …" (one paragraph
 *   each, arrows between) become one numbered list;
 * - /shillong-taxi/'s Cabs search form opens on Hourly (Shillong) when it was still saved
 *   on the old Outstation setting.
 * Nothing else changes; nothing is added. Running it again changes nothing. Restart
 * `npm run dev` afterwards (its cache holds the old pages).
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

const PATHS = ["/shillong-taxi/", "/shillong-airport-taxi/", "/shillong-sightseeing-taxi/"];
const JSON_FILES: Record<string, string> = {
  "/shillong-taxi/": "src/content/pages/shillong-taxi.json",
  "/shillong-airport-taxi/": "src/content/pages/shillong-airport-taxi.json",
  "/shillong-sightseeing-taxi/": "src/content/pages/shillong-sightseeing-taxi.json",
};

/** Emojis and dingbats (with their joiners); ★ and ☆ are kept. */
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\uFE0F\u200D\u20E3]/u;
const EMOJI_RUN = /\s*(?:[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\uFE0F\u200D\u20E3])+\s*/gu;
const KEEP = /[★☆]/u;
const SKIP_KEYS = new Set(["href", "src", "image", "type", "level", "ordered", "bold", "italic"]);

function cleanText(s: string): string {
  if (!EMOJI.test(s)) return s;
  return s.replace(EMOJI_RUN, (m, offset: number, whole: string) => {
    if (KEEP.test(m)) return m;
    const before = whole.slice(0, offset).trim();
    const after = whole.slice(offset + m.length).trim();
    if (before && after) return " · ";
    // At the start or end: keep a space that separated it from a neighbouring run.
    return before ? (/\s$/.test(m) ? " " : "") : /^\s/.test(m) && offset > 0 ? " " : "";
  });
}

function cleanValue(v: unknown): unknown {
  if (typeof v === "string") return cleanText(v);
  if (Array.isArray(v)) return v.map(cleanValue);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, SKIP_KEYS.has(k) ? x : cleanValue(x)]));
  return v;
}

type Run = { text?: string; [k: string]: unknown };
type Block = { type: string; content?: Run[]; [k: string]: unknown };

const runsText = (b: Block) => (b.content ?? []).map((r) => r.text ?? "").join("");
const isArrow = (b: Block) => b.type === "p" && /^\s*[➜→➔➝➞⇒]\s*$/u.test(runsText(b));
const isEmptyP = (b: Block) => b.type === "p" && !runsText(b).trim();
const isSliderArrow = (b: Block) => b.type === "p" && /^\s*[❮❯‹›]\s*$/u.test(runsText(b));

function cleanBlocks(blocks: Block[]): Block[] {
  const out: Block[] = [];
  for (let i = 0; i < blocks.length; i++) {
    // "Step ➜ Step ➜ Step": paragraphs with an arrow paragraph between each → one numbered list.
    if (blocks[i]!.type === "p" && blocks[i + 1] && isArrow(blocks[i + 1]!) && blocks[i + 2]?.type === "p") {
      const steps: Block[] = [blocks[i]!];
      let j = i + 1;
      while (blocks[j] && isArrow(blocks[j]!) && blocks[j + 1]?.type === "p" && !isArrow(blocks[j + 1]!)) {
        steps.push(blocks[j + 1]!);
        j += 2;
      }
      if (steps.length >= 2) {
        const items = steps.map((s) => (cleanValue(s.content) as Run[]).map((r) => ({ ...r, text: (r.text ?? "").trim() })).filter((r) => r.text));
        out.push({ type: "list", ordered: true, items });
        i = j - 1;
        continue;
      }
    }
    if (isSliderArrow(blocks[i]!)) continue;
    const cleaned = cleanValue(blocks[i]) as Block;
    if (cleaned.type === "p") {
      cleaned.content = (cleaned.content ?? []).filter((r) => r.text !== "");
      if (isEmptyP(cleaned)) continue;
    }
    out.push(cleaned);
  }
  return out;
}

function cleanContent(path: string, content: Record<string, unknown>): Record<string, unknown> {
  const next: Record<string, unknown> = { ...content, blocks: cleanBlocks((content.blocks as Block[]) ?? []) };
  const box = content.bookingBox as { tab?: string } | undefined;
  if (path === "/shillong-taxi/" && box?.tab === "outstation") next.bookingBox = { tab: "hourly", city: "Shillong" };
  return next;
}

const emojiCount = (v: unknown) => [...JSON.stringify(v).matchAll(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]/gu)].filter((m) => !KEEP.test(m[0])).length;

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const { getDb } = await import("@/server/db/prisma");
  const { pageSchema } = await import("@/content/pages/schema");
  const db = getDb();

  for (const path of PATHS) {
    const row = await db.page.findUnique({ where: { path }, select: { id: true, path: true, layout: true, category: true, content: true } });
    if (!row) {
      console.log(`${path}: not in this database, skipped.`);
    } else {
      const content = row.content as Record<string, unknown>;
      const next = cleanContent(path, content);
      if (isDeepStrictEqual(content, next)) {
        console.log(`${path}: already clean.`);
      } else {
        // The page must still pass the website's check before it is saved.
        const checked = pageSchema.safeParse({ ...next, path: row.path, layout: row.layout, category: row.category });
        if (!checked.success) throw new Error(`${path} would fail the page check: ${checked.error.message}`);
        const before = (content.blocks as Block[]).length;
        const after = (next.blocks as Block[]).length;
        console.log(`${path}: ${emojiCount(content.blocks)} emojis → ${emojiCount(next.blocks)}, ${before} blocks → ${after}${next.bookingBox !== content.bookingBox ? ", search form → Hourly (Shillong)" : ""}.`);
        if (!dryRun) await db.page.update({ where: { id: row.id }, data: { content: next as object } });
      }
    }

    const file = JSON_FILES[path]!;
    if (existsSync(file)) {
      const json = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
      const cleaned = { ...json, blocks: cleanBlocks((json.blocks as Block[]) ?? []) };
      if (isDeepStrictEqual(json, cleaned)) console.log(`  ${file}: already clean.`);
      else {
        console.log(`  ${file}: ${emojiCount(json.blocks)} emojis → ${emojiCount(cleaned.blocks)}.`);
        if (!dryRun) writeFileSync(file, `${JSON.stringify(cleaned, null, 2)}\n`);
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
