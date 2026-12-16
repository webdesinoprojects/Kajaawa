/**
 * One-off switch-over for a database saved before 16 Dec 2026, when each destination kept
 * its attractions inside its own content. From then on attractions are their own records
 * (the `attractions` table, Admin → Attractions), and the destination keeps only their
 * order (`attractionOrder`).
 *
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-attractions.ts --dry-run
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-attractions.ts
 *
 * Every destination without an `attractionOrder` gets one: its attractions in the order it
 * shows them now, so its pages keep that order once the website reads the attractions table
 * (without it, they would show newest first). The destination's "last saved" stays as it
 * was. Its copy of the attractions is not touched (the live site's older code reads it).
 * Running it again changes nothing. A fresh database needs none of this: the destination
 * files carry `attractionOrder`, and the attraction files come in with
 * `npm run content:import -- --only attractions`.
 */
import { existsSync } from "node:fs";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const { getDb } = await import("@/server/db/prisma");
  const db = getDb();
  try {
    const rows = await db.destination.findMany({ select: { id: true, slug: true, content: true, updatedAt: true } });
    const attractions = await db.attraction.findMany({ select: { slug: true, destinationSlug: true } });
    for (const r of rows) {
      const content = r.content as { attractions?: { slug?: unknown }[]; attractionOrder?: unknown } & Record<string, unknown>;
      if (Array.isArray(content.attractionOrder)) {
        console.log(`  ${r.slug}: has an attraction order already, left alone.`);
        continue;
      }
      const order = (content.attractions ?? []).map((a) => String(a?.slug ?? "")).filter(Boolean);
      const records = new Set(attractions.filter((a) => a.destinationSlug === r.slug).map((a) => a.slug));
      const missing = order.filter((s) => !records.has(s));
      if (missing.length) console.log(`  ${r.slug}: no attraction record yet for ${missing.join(", ")} (run the attractions import first).`);
      console.log(`  ${r.slug}: attraction order = ${order.join(", ") || "(none)"}${dryRun ? " (dry run)" : ""}`);
      if (!dryRun) {
        await db.destination.update({ where: { id: r.id }, data: { content: { ...content, attractionOrder: order } as object, updatedAt: r.updatedAt } });
      }
    }
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
