/**
 * One-off switch of the experiences' stays to the hotel list (Admin → Hotels, 16 Dec 2026),
 * after scripts/switch-hotels.ts made the list from the tours. Before then each stay typed its
 * hotel ({ place: "Shillong", name: "Hotel Polo Tower or similar", stars: 4, nights: 1, images:
 * [sample photos] }). This points each stay at the hotel of that name on the list
 * ({ …, hotels: ["hotel-polo-tower"], similar: true }), drops the stay's own photos (they were
 * sample destination photos, not the hotels: decided 16 Dec 2026), and gives a hotel with no
 * stars yet the stars the stay had. The stay's `name`, `stars` and `nights` stay as they are
 * (the live site's older code shows them).
 *
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-experience-hotels.ts --dry-run
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-experience-hotels.ts
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-experience-hotels.ts --files
 *
 * A stay whose hotel isn't on the list is reported and left as it is. Without `--files` it
 * changes this database (keeping "last saved"); with `--files`, src/content/experiences/data/
 * and src/content/hotels/data/. Running it again changes nothing.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

type Stay = { place: string; name: string; stars?: number; nights?: number; image?: unknown; images?: unknown[]; hotels?: string[]; similar?: boolean };
type Pkg = { name?: string; hotels?: Stay[] } & Record<string, unknown>;
type Hotel = { slug: string; name: string; stars?: number } & Record<string, unknown>;

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const hotelName = (stayName: string) => stayName.replace(/\s*(or\s+)?similar\.?$/i, "").trim();

/**
 * Writes JSON the way the experience files are written: 2 spaces, short lists of plain values
 * on one line (up to 100 characters), the file's own line ends. Reproduces them exactly.
 */
const writeLike = (file: string, data: unknown) => {
  const eol = readFileSync(file, "utf8").includes("\r\n") ? "\r\n" : "\n";
  writeFileSync(file, `${layout(data, 0)}\n`.replace(/\n/g, eol));
};

function layout(v: unknown, depth: number): string {
  const pad = "  ".repeat(depth);
  const inner = "  ".repeat(depth + 1);
  if (Array.isArray(v)) {
    if (!v.length) return "[]";
    if (v.every((x) => x === null || typeof x !== "object")) {
      const one = `[${v.map((x) => JSON.stringify(x)).join(", ")}]`;
      if (one.length + pad.length <= 100) return one;
    }
    return `[\n${v.map((x) => inner + layout(x, depth + 1)).join(",\n")}\n${pad}]`;
  }
  if (v && typeof v === "object") {
    const entries = Object.entries(v);
    if (!entries.length) return "{}";
    return `{\n${entries.map(([k, x]) => `${inner}${JSON.stringify(k)}: ${layout(x, depth + 1)}`).join(",\n")}\n${pad}}`;
  }
  return JSON.stringify(v);
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const files = process.argv.includes("--files");
  const { getDb } = await import("@/server/db/prisma");
  const db = getDb();
  const hotelsDir = path.join("src", "content", "hotels", "data");
  const expDir = path.join("src", "content", "experiences", "data");

  try {
    const hotels: Hotel[] = files
      ? readdirSync(hotelsDir)
          .filter((f) => f.endsWith(".json"))
          .map((f) => JSON.parse(readFileSync(path.join(hotelsDir, f), "utf8")) as Hotel)
      : (await db.hotel.findMany({ select: { slug: true, name: true, content: true } })).map((h) => ({ ...(h.content as object), slug: h.slug, name: h.name }) as Hotel);
    const byKey = new Map(hotels.map((h) => [key(h.name), h]));
    const starsFor = new Map<string, number>();

    const experiences: { slug: string; packages: Pkg[]; file?: string; raw?: Record<string, unknown> }[] = files
      ? readdirSync(expDir)
          .filter((f) => f.endsWith(".json"))
          .map((f) => {
            const raw = JSON.parse(readFileSync(path.join(expDir, f), "utf8")) as Record<string, unknown> & { slug: string; packages: Pkg[] };
            return { slug: raw.slug, packages: raw.packages, file: path.join(expDir, f), raw };
          })
      : (await db.experience.findMany({ select: { slug: true, content: true } })).map((r) => ({ slug: r.slug, packages: (r.content as { packages: Pkg[] }).packages }));

    for (const e of experiences) {
      let changed = 0;
      const packages = e.packages.map((p) => ({
        ...p,
        hotels: (p.hotels ?? []).map((s) => {
          if (s.hotels?.length) return s;
          const h = byKey.get(key(hotelName(s.name)));
          if (!h) {
            console.log(`  ! ${e.slug}, ${p.name}: no hotel “${hotelName(s.name)}” on the list; left as typed.`);
            return s;
          }
          changed++;
          if (s.stars && !h.stars) starsFor.set(h.slug, s.stars);
          const next: Stay = { ...s, images: [], hotels: [h.slug], similar: /similar/i.test(s.name) };
          delete next.image;
          console.log(`  ${e.slug}, ${p.name}: ${s.place} → ${h.name} (${h.slug})${next.similar ? ", or similar" : ""}, photos dropped`);
          return next;
        }),
      }));
      if (!changed || dryRun) continue;
      if (files) writeLike(e.file!, { ...e.raw, packages });
      else {
        const row = await db.experience.findUniqueOrThrow({ where: { slug: e.slug }, select: { id: true, content: true, updatedAt: true } });
        await db.experience.update({ where: { id: row.id }, data: { content: { ...(row.content as object), packages } as object, updatedAt: row.updatedAt } });
      }
    }

    for (const [slug, stars] of starsFor) {
      console.log(`  hotel ${slug}: ${stars}★ (from the experience)${dryRun ? " (dry run)" : ""}`);
      if (dryRun) continue;
      if (files) {
        const file = path.join(hotelsDir, `${slug}.json`);
        const h = JSON.parse(readFileSync(file, "utf8")) as Hotel;
        const { slug: s, name, place, type, ...rest } = h as Hotel & { place: string; type: string };
        writeFileSync(file, `${JSON.stringify({ slug: s, name, place, type, stars, ...rest }, null, 2)}\n`);
      } else {
        const row = await db.hotel.findUniqueOrThrow({ where: { slug }, select: { id: true, content: true, updatedAt: true } });
        await db.hotel.update({ where: { id: row.id }, data: { content: { ...(row.content as object), stars } as object, updatedAt: row.updatedAt } });
      }
    }
    console.log(`Done${dryRun ? " (dry run)" : ""}.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
