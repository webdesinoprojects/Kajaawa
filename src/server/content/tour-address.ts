import "server-only";
import { getDb } from "@/server/db/prisma";
import { ApiError } from "@/server/utils/api-error";

/**
 * Tours and experiences share one address style, /tours/<slug>/ (client decision,
 * 10 Dec 2026), but live in two tables, each unique on its own. If both had the same
 * slug the tour would win and the experience would never show. So a new one may not
 * take an address the other kind already uses (drafts count: they publish later).
 */
export async function assertTourAddressFree(slug: string, adding: "tour" | "experience"): Promise<void> {
  const db = getDb();
  const taken =
    adding === "tour"
      ? await db.experience.findUnique({ where: { slug }, select: { id: true } })
      : await db.tour.findUnique({ where: { slug }, select: { id: true } });
  if (taken) {
    const other = adding === "tour" ? "An experience" : "A tour";
    throw ApiError.validation({ slug: `${other} already uses /tours/${slug}/. Tours and experiences share these addresses, so choose another.` });
  }
}
