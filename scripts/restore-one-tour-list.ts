/**
 * Undoes scripts/switch-one-tour-list.ts from its backup (.switch-backups/one-tour-list-*.json),
 * e.g. while the live site still runs the older code on the same database (TODO.md):
 * - every tour in the backup gets its content, title, status, list place and "last saved" back;
 * - tours that weren't in the backup (the experiences the switch copied in) are deleted;
 * - every experience gets its status and "last saved" back (the switch only set them to draft).
 * A tour saved in the admin after the switch is reported and left alone unless `--force`.
 *
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/restore-one-tour-list.ts <backup.json> --dry-run
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/restore-one-tour-list.ts <backup.json>
 */
import { existsSync, readFileSync } from "node:fs";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

type Row = { id: string; slug: string; status: string; content: unknown; title?: string; sortOrder?: number; updatedAt: string };

async function main(): Promise<void> {
  const file = process.argv.slice(2).find((a) => !a.startsWith("--"));
  if (!file) throw new Error("Give the backup file.");
  const dryRun = process.argv.includes("--dry-run");
  const force = process.argv.includes("--force");
  const backup = JSON.parse(readFileSync(file, "utf8")) as { tours: Row[]; experiences: Row[] };
  const { getDb } = await import("@/server/db/prisma");
  const db = getDb();
  try {
    const now = await db.tour.findMany({ select: { id: true, slug: true, updatedAt: true, content: true } });
    const kept = new Map(backup.tours.map((t) => [t.id, t]));
    const switchedAt = new Map(now.map((t) => [t.id, t.updatedAt.toISOString()]));
    let restored = 0;
    let skipped = 0;
    for (const t of backup.tours) {
      if (!switchedAt.has(t.id)) {
        console.log(`  ✗ tour ${t.slug}: no longer in the database, left out.`);
        continue;
      }
      // The switch kept each row's "last saved"; a different one means someone saved it since.
      if (switchedAt.get(t.id) !== new Date(t.updatedAt).toISOString() && !force) {
        console.log(`  ! tour ${t.slug}: saved in the admin after the switch; left as it is (add --force to restore it anyway).`);
        skipped++;
        continue;
      }
      restored++;
      if (!dryRun) {
        await db.tour.update({
          where: { id: t.id },
          data: { content: t.content as object, title: t.title ?? t.slug, status: t.status as "draft" | "published", sortOrder: t.sortOrder ?? 0, updatedAt: new Date(t.updatedAt) },
        });
      }
    }
    const added = now.filter((t) => !kept.has(t.id));
    for (const t of added) {
      console.log(`  tour ${t.slug}: added by the switch, deleted${dryRun ? " (dry run)" : ""}.`);
      if (!dryRun) await db.tour.delete({ where: { id: t.id } });
    }
    for (const e of backup.experiences) {
      if (!dryRun) await db.experience.update({ where: { id: e.id }, data: { status: e.status as "draft" | "published", updatedAt: new Date(e.updatedAt) } });
    }
    console.log(`  ${restored} tours restored, ${skipped} left (saved since), ${added.length} copied experiences deleted, ${backup.experiences.length} experiences back to their status.${dryRun ? " Dry run: nothing written." : ""}`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
