/**
 * One-off switch-over to tour cards showing the page photos (16 Dec 2026). Before then a tour
 * had its own card photo; since then its cards show its page photos (`gallery`), photo 1
 * first. A tour whose card photo is not among its page photos gets it added at the end of
 * them (user's decision), so no photo is lost.
 *
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-card-photos.ts --dry-run
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-card-photos.ts
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-card-photos.ts --files
 *
 * The added photo has an empty description: the media library's description fills it, as
 * for the other page photos. `card.image` itself is left as it is (the live site's older code
 * shows it until deploy; TODO.md).
 *
 * Without `--files` it changes this database (drafts too), keeping each tour's "last saved";
 * then restart `npm run dev`. With `--files` it changes the repo's tour files instead
 * (src/content/tours, keeping their own layout), which a fresh database is filled from. A tour
 * whose card photo is already among its page photos is left alone, so running it again
 * changes nothing.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

const TOURS_DIR = path.join("src", "content", "tours");

/** The card photo to add, or null when there is none or it is already a page photo. */
function missingCardPhoto(content: Record<string, unknown>): string | null {
  const card = content.card as { image?: unknown } | undefined;
  const image = typeof card?.image === "string" ? card.image.trim() : "";
  if (!image) return null;
  const gallery = Array.isArray(content.gallery) ? (content.gallery as { src?: unknown }[]) : [];
  return gallery.some((g) => g?.src === image) ? null : image;
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const files = process.argv.includes("--files");
  const note = dryRun ? " (dry run)" : "";
  let added = 0;
  let total = 0;

  if (files) {
    for (const f of readdirSync(TOURS_DIR).filter((n) => n.endsWith(".json")).sort()) {
      const file = path.join(TOURS_DIR, f);
      const text = readFileSync(file, "utf8");
      total++;
      const photo = missingCardPhoto(JSON.parse(text) as Record<string, unknown>);
      if (!photo) continue;
      added++;
      console.log(`  ${path.basename(f, ".json")}: + ${photo}${note}`);
      if (!dryRun) {
        const next = withGalleryPhoto(text, photo);
        const check = JSON.parse(next) as { gallery: { src: string }[] };
        if (check.gallery.at(-1)?.src !== photo) throw new Error(`${f}: the photo did not land at the end of the gallery.`);
        writeFileSync(file, next);
      }
    }
  } else {
    const { getDb } = await import("@/server/db/prisma");
    const db = getDb();
    try {
      for (const t of await db.tour.findMany({ select: { id: true, slug: true, status: true, content: true, updatedAt: true }, orderBy: { slug: "asc" } })) {
        total++;
        const content = t.content as Record<string, unknown>;
        const photo = missingCardPhoto(content);
        if (!photo) continue;
        added++;
        console.log(`  ${t.slug} (${t.status}): + ${photo}${note}`);
        if (dryRun) continue;
        const gallery = Array.isArray(content.gallery) ? content.gallery : [];
        await db.tour.update({
          where: { id: t.id },
          data: { content: { ...content, gallery: [...gallery, { src: photo, alt: "" }] } as object, updatedAt: t.updatedAt },
        });
      }
    } finally {
      await db.$disconnect();
    }
  }
  console.log(`  ${added} of ${total} tours get their card photo added at the end of their page photos${note}.`);
}

/** Adds `{ "src": photo, "alt": "" }` as the gallery's last item, keeping the file's own layout. */
function withGalleryPhoto(text: string, photo: string): string {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const item = [`    {`, `      "src": ${JSON.stringify(photo)},`, `      "alt": ""`, `    }`].join(eol);
  const empty = /^ {2}"gallery": \[\],?$/m.exec(text);
  if (empty) return text.replace(empty[0], `  "gallery": [${eol}${item}${eol}  ]${empty[0].endsWith(",") ? "," : ""}`);
  const start = text.search(/^ {2}"gallery": \[/m);
  if (start < 0) throw new Error("No gallery in this file.");
  const close = new RegExp(`^ {2}\\]`, "m").exec(text.slice(start));
  if (!close) throw new Error("The gallery's end was not found.");
  const end = start + close.index;
  // The last item ends with "    }" just before; give it a comma and add the new one.
  const before = text.slice(0, end).replace(/\s*$/, "");
  return `${before},${eol}${item}${eol}${text.slice(end)}`;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
