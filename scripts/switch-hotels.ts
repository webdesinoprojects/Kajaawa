/**
 * One-off switch to the hotel list (Admin → Hotels, 16 Dec 2026). Before then each stop of a
 * tour package typed its hotels in one line: { place: "Shillong", names: "Hotel Blue Pine/ Sky
 * View Guest House/ Similar" }. This creates one hotel per name (published, no photos yet: tour
 * pages keep showing them as names until photos are added) and links each stop to them:
 * { …, hotels: ["hotel-blue-pine", "sky-view-guest-house"], similar: true }.
 *
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-hotels.ts --dry-run
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-hotels.ts
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-hotels.ts --files
 *
 * Cleaning (HOTELS_REVIEW.md, answered 16 Dec 2026: the guesses there were accepted):
 * - names that differ only in capitals, spaces, dots or dashes are one hotel;
 * - a line naming several hotels ("La Kupar Inn, Abode of Clouds Resort") is split;
 * - "Similar" / "or similar" / "Simila" is never a hotel: it sets the stop's `similar`;
 * - the spelling variants in section 1 of the review are merged (not Holiday Hills in Bomdila);
 * - each hotel's place is where it is listed most, with the review's section 2 answers (the two
 *   Kajaawa camps: Shnongpdeng; Betelnut Resort: Dawki; Hotel Centre Point: two hotels);
 * - the stop place "Shnongpdend" becomes "Shnongpdeng".
 * Each stop keeps its typed `names` line as it is (the live site's older code shows it); a
 * tour's next save rewrites it from the picked hotels.
 *
 * Without `--files` it changes this database, keeping each tour's "last saved"; then restart
 * `npm run dev`. With `--files` it writes src/content/hotels/data/ and the stops in
 * src/content/tours/*.json (their own layout kept), which a fresh database is filled from.
 * Hotels that exist already are left as they are, and stops that have hotels are skipped, so
 * running it again changes nothing.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

type Stop = { place: string; names: string; hotels?: string[]; similar?: boolean };
type HotelPlan = { slug: string; name: string; place: string; type: string; uses: number };

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** The review's merges (section 1): spelling → the hotel it is. */
const MERGE: Record<string, string> = {
  abobeofclouds: "Abode of Clouds",
  abodeofclouds: "Abode of Clouds",
  abodeofcloudsresort: "Abode of Clouds",
  kajaawaprivate: "Kajaawa Private Camping",
  mcrown: "M-Crown Hotel",
  mcrownhotel: "M-Crown Hotel",
  cafecherrapunjee: "Cafe Cherrapunji",
  cherrapunjeeholidayresort: "Cherrapunji Holiday Resort",
  bettlenutresort: "Betelnut Resort",
  rikynjai: "Ri Kynjai Hotel",
  theloftexecutiveinn: "Loft Executive Inn",
  loftexectuiveinn: "Loft Executive Inn",
  hotelpolotowers: "Hotel Polo Tower",
  infinityresorts: "Infinity Resort",
  // Found while switching (HOTELS_REVIEW.md, section 4): the same words reordered.
  ioraretreat: "IORA The Retreat",
  borgosresort: "Resort Borgos",
  // The review's "cleaned automatically" names, spelled as listed there.
  aishaguesthouse: "Aisha Guesthouse",
  lamingguesthouse: "Laming Guest House",
  brightstarhomestay: "Brightstar Homestay",
  nkhotel: "N.K. Hotel",
  hotelislandpark: "Hotel Island Park",
  hotelbluepine: "Hotel Blue Pine",
  kajaawacamping: "Kajaawa Camping",
  kajaawaprivatecamping: "Kajaawa Private Camping",
};

/** The review's section 2: where a hotel listed under two places is. */
const PLACE: Record<string, string> = { kajaawacamping: "Shnongpdeng", kajaawaprivatecamping: "Shnongpdeng", betelnutresort: "Dawki" };
/** Listed under two places but two different hotels (section 2.4): one per place. */
const PER_PLACE = new Set(["hotelcentrepoint"]);
/** The review's section 3: stop place typos. */
const PLACE_FIX: Record<string, string> = { Shnongpdend: "Shnongpdeng" };

/** A typed line's hotel names, cleaned, and whether it said "similar". */
function splitLine(line: string): { names: string[]; similar: boolean } {
  const similar = /simil/i.test(line);
  const names = line
    .split(/\/|,|\bor\b/i)
    .map((piece) => piece.replace(/\s+/g, " ").trim().replace(/\s*(or\s+)?simil[a-z]*\.?$/i, "").trim())
    .filter((n) => n && !/^simil/i.test(n));
  return { names, similar };
}

/** What kind of place a name says it is. */
function typeOf(name: string): string {
  if (/\bcamp(ing|s)?\b/i.test(name)) return "camp";
  if (/home ?stay/i.test(name)) return "homestay";
  if (/guest ?house|\blodge\b/i.test(name)) return "guest-house";
  if (/resort|retreat|cottage/i.test(name)) return "resort";
  return "hotel";
}

const slugOf = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100) || "hotel";

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const files = process.argv.includes("--files");
  const { upgradeTour } = await import("@/content/tours/schema");
  const { getDb } = await import("@/server/db/prisma");
  const db = getDb();

  try {
    // 1. Every tour's stops, from the database or the files.
    type TourStops = { slug: string; tiers: Stop[][]; file?: string };
    const tours: TourStops[] = [];
    if (files) {
      const dir = path.join("src", "content", "tours");
      // Old files where a package's first stop is stuck in its name get it back as a stop first.
      if (!dryRun) for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) unstickLostStops(path.join(dir, f), upgradeTour);
      for (const f of readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) {
        const raw = JSON.parse(readFileSync(path.join(dir, f), "utf8")) as { slug?: string };
        const up = upgradeTour(raw) as { price?: { tiers?: { stays?: Stop[] }[] } };
        tours.push({ slug: raw.slug ?? f, tiers: (up.price?.tiers ?? []).map((t) => t.stays ?? []), file: path.join(dir, f) });
      }
    } else {
      for (const r of await db.tour.findMany({ select: { slug: true, content: true }, orderBy: { slug: "asc" } })) {
        const c = r.content as { price?: { tiers?: { stays?: Stop[] }[] } };
        tours.push({ slug: r.slug, tiers: (c.price?.tiers ?? []).map((t) => t.stays ?? []) });
      }
    }

    // 2. The hotels they name, cleaned and merged.
    const groups = new Map<string, { names: Map<string, number>; places: Map<string, number> }>();
    const groupKey = (name: string, place: string) => {
      const merged = MERGE[key(name)];
      const k = key(merged ?? name);
      return PER_PLACE.has(k) ? `${k}@${key(place)}` : k;
    };
    for (const t of tours)
      for (const stops of t.tiers)
        for (const stop of stops) {
          if (stop.hotels?.length) continue;
          const place = PLACE_FIX[stop.place.trim()] ?? stop.place.trim();
          for (const name of splitLine(stop.names).names) {
            const k = groupKey(name, place);
            const g = groups.get(k) ?? { names: new Map(), places: new Map() };
            const shown = MERGE[key(name)] ?? name;
            g.names.set(shown, (g.names.get(shown) ?? 0) + 1);
            g.places.set(place, (g.places.get(place) ?? 0) + 1);
            groups.set(k, g);
          }
        }

    const most = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]![0];
    const existing = files
      ? new Map(
          (existsSync(path.join("src", "content", "hotels", "data")) ? readdirSync(path.join("src", "content", "hotels", "data")) : [])
            .filter((f) => f.endsWith(".json"))
            .map((f) => {
              const h = JSON.parse(readFileSync(path.join("src", "content", "hotels", "data", f), "utf8")) as { slug: string; name: string; place: string };
              return [h.slug, h] as const;
            }),
        )
      : new Map((await db.hotel.findMany({ select: { slug: true, name: true, place: true } })).map((h) => [h.slug, h]));
    const taken = new Set(existing.keys());
    const plans = new Map<string, HotelPlan>();
    for (const [k, g] of [...groups].sort((a, b) => most(a[1].names).localeCompare(most(b[1].names)))) {
      const name = most(g.names);
      const place = PLACE[k] ?? most(g.places);
      // The same hotel added before (same name and place) is reused, not added again.
      const same = [...existing.values()].find((h) => key(h.name) === key(name) && key(h.place) === key(place));
      let slug = same?.slug ?? slugOf(PER_PLACE.has(k.split("@")[0]!) ? `${name} ${place}` : name);
      if (!same) for (let n = 2; taken.has(slug); n++) slug = `${slugOf(name)}-${n}`;
      taken.add(slug);
      plans.set(k, { slug, name, place, type: typeOf(name), uses: [...g.places.values()].reduce((a, b) => a + b, 0) });
    }
    const added = [...plans.values()].filter((p) => !existing.has(p.slug));
    console.log(`Hotels: ${plans.size} named by the tours, ${added.length} to add${dryRun ? " (dry run)" : ""}.`);
    for (const p of [...plans.values()].sort((a, b) => a.name.localeCompare(b.name)))
      console.log(`  ${existing.has(p.slug) ? "=" : "+"} ${p.name} · ${p.place} · ${p.type} · ${p.uses} mention${p.uses === 1 ? "" : "s"}  [${p.slug}]`);

    // 3. Add the hotels.
    if (!dryRun) {
      for (const p of added) {
        const content = { name: p.name, place: p.place, type: p.type, images: [], description: "", facilities: [] };
        if (files) {
          const dir = path.join("src", "content", "hotels", "data");
          mkdirSync(dir, { recursive: true });
          writeFileSync(path.join(dir, `${p.slug}.json`), `${JSON.stringify({ slug: p.slug, ...content }, null, 2)}\n`);
        } else {
          await db.hotel.create({ data: { slug: p.slug, status: "published", name: p.name, place: p.place, content } });
        }
      }
    }

    // 4. Link each stop.
    const link = (stop: Stop): Stop => {
      if (stop.hotels?.length) return stop;
      const place = PLACE_FIX[stop.place.trim()] ?? stop.place;
      const { names, similar } = splitLine(stop.names);
      // Nothing typed: nothing to link.
      if (!names.length) return stop;
      const hotels = [...new Set(names.map((n) => plans.get(groupKey(n, place.trim()))!.slug))];
      return { ...stop, place, hotels, similar };
    };
    let linkedStops = 0;
    let changedTours = 0;
    for (const t of tours) {
      const next = t.tiers.map((stops) => stops.map(link));
      const changed = next.flat().filter((s, i) => s !== t.tiers.flat()[i]);
      if (!changed.length) continue;
      changedTours++;
      linkedStops += changed.length;
      if (dryRun) continue;
      if (files) {
        writeFileSync(t.file!, withStopLinks(readFileSync(t.file!, "utf8"), t.tiers.flat(), next.flat()));
        // The file must still read back to the same stops, now linked.
        const back = upgradeTour(JSON.parse(readFileSync(t.file!, "utf8"))) as { price?: { tiers?: { stays?: Stop[] }[] } };
        const got = JSON.stringify((back.price?.tiers ?? []).flatMap((x) => (x.stays ?? []).map((s) => [s.place, s.names, s.hotels, s.similar])));
        const want = JSON.stringify(next.flat().map((s) => [s.place, s.names, s.hotels, s.similar]));
        if (got !== want) throw new Error(`${t.file}: the stops didn't read back as written; check it by hand.`);
      } else {
        const row = await db.tour.findUniqueOrThrow({ where: { slug: t.slug }, select: { id: true, content: true, updatedAt: true } });
        const c = row.content as { price: { tiers: { stays?: Stop[] }[] } } & Record<string, unknown>;
        const tiers = c.price.tiers.map((tier, i) => ({ ...tier, stays: next[i] ?? tier.stays }));
        await db.tour.update({ where: { id: row.id }, data: { content: { ...c, price: { ...c.price, tiers } } as object, updatedAt: row.updatedAt } });
      }
    }
    console.log(`Tours: ${linkedStops} stops in ${changedTours} tours linked to hotels${dryRun ? " (dry run)" : ""}.`);
  } finally {
    await db.$disconnect();
  }
}

/**
 * In a tour file, each stop's `"names": …` line gets `"hotels"` and `"similar"` after it (and a
 * fixed place), keeping the file's own layout. The file may list packages in another order than
 * the page, so each stop is found anywhere in the file, the first one not used yet; identical
 * stops get identical links, so which copy is used doesn't matter.
 */
function withStopLinks(text: string, before: Stop[], after: Stop[]): string {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const edits: { start: number; end: number; text: string }[] = [];
  before.forEach((old, i) => {
    const next = after[i]!;
    if (next === old) return;
    const placeLine = new RegExp(`^( *)"place": ${escape(JSON.stringify(old.place))},\\r?\\n( *)"names": ${escape(JSON.stringify(old.names))}(?=\\r?\\n)`, "gm");
    let m: RegExpExecArray | null;
    while ((m = placeLine.exec(text)) && edits.some((e) => e.start === m!.index));
    if (!m) throw new Error(`Couldn't find the stop ${old.place}: ${old.names}`);
    const indent = m[2]!;
    edits.push({
      start: m.index,
      end: m.index + m[0].length,
      text: `${m[1]}"place": ${JSON.stringify(next.place)},${eol}${indent}"names": ${JSON.stringify(next.names)},${eol}${indent}"hotels": ${JSON.stringify(next.hotels).replaceAll(",", ", ")},${eol}${indent}"similar": ${next.similar}`,
    });
  });
  let out = text;
  for (const e of edits.sort((a, b) => b.start - a.start)) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  return out;
}

/**
 * Some old tour files lost a hotel group's name ("Standard") and have its first stop as the
 * name instead ("Shillong: Hotel Blue Pine/ Similar"); upgradeTour puts it back on every read
 * (src/content/tours/schema.ts). This writes that into the file once, the same way (the group
 * becomes "Standard", or "Package" when there is a Standard already), so the stop can be
 * linked. The file must read back to the same packages as before.
 */
function unstickLostStops(file: string, upgradeTour: (raw: unknown) => unknown): void {
  const text = readFileSync(file, "utf8");
  const raw = JSON.parse(text) as { main?: { kind: string; tiers?: { name: string; stays: unknown[] }[] }[]; price?: { tiers?: { name?: string }[] } };
  const groups = raw.main?.find((s) => s.kind === "hotels")?.tiers ?? [];
  const k = (s: string | undefined) => (s ?? "").trim().toLowerCase();
  const named = new Set(groups.map((g) => k(g.name)));
  const priced = new Set((raw.price?.tiers ?? []).map((t) => k(t.name)));
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  let out = text;
  for (const g of groups) {
    const lost = /^([^:]{2,40}):\s*(.+)$/.exec(g.name);
    if (!lost || priced.has(k(g.name))) continue;
    const name = named.has("standard") ? "Package" : "Standard";
    const re = new RegExp(`( *)"name": ${escape(JSON.stringify(g.name))},(\\r?\\n)( *)"stays": \\[(\\r?\\n)?`);
    const m = re.exec(out);
    if (!m) throw new Error(`${file}: couldn't find the package “${g.name}”.`);
    const ind = m[3]!;
    const stop = `${ind}  {${eol}${ind}    "place": ${JSON.stringify(lost[1]!.trim())},${eol}${ind}    "names": ${JSON.stringify(lost[2]!.trim())}${eol}${ind}  }`;
    const rest = g.stays.length ? `,${eol}` : eol + ind;
    out = out.slice(0, m.index) + `${m[1]}"name": ${JSON.stringify(name)},${eol}${ind}"stays": [${eol}${stop}${rest}` + out.slice(m.index + m[0].length);
  }
  if (out === text) return;
  const read = (t: string) => JSON.stringify((upgradeTour(JSON.parse(t)) as { price?: unknown }).price);
  if (read(out) !== read(text)) throw new Error(`${file}: putting the stuck stop back changed its packages; check it by hand.`);
  writeFileSync(file, out);
  console.log(`  ${path.basename(file)}: a package's first stop was stuck in its name; put back as a stop.`);
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
