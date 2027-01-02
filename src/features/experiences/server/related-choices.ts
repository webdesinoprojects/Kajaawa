import "server-only";
import { lengthGroupOf } from "@/content/tours/unified-schema";
import { checkTourDraft } from "@/features/tours/tours-admin.schema";
import { getDb } from "@/server/db/prisma";
import type { RelatedChoice } from "../related-choice.types";

/**
 * What "You might also like" can pick (client decisions, 18 Dec 2026): every tour in Admin →
 * Tours, whatever its type, drafts too (marked; the website skips them), but never the one being
 * edited. Experiences not moved into `tours` yet (scripts/switch-one-tour-list.ts) are added
 * from their own table. Each comes with its length, destinations and themes for the search's
 * filters.
 */
export async function relatedChoices(excludeSlug?: string): Promise<RelatedChoice[]> {
  const db = getDb();
  const select = { slug: true, title: true, status: true, content: true } as const;
  const [tours, experiences] = await Promise.all([
    db.tour.findMany({ select, orderBy: [{ title: "asc" }, { slug: "asc" }] }),
    db.experience.findMany({ select, orderBy: [{ title: "asc" }, { slug: "asc" }] }),
  ]);
  const moved = new Set(tours.map((t) => t.slug));
  return [...tours, ...experiences.filter((e) => !moved.has(e.slug))]
    .filter((row) => row.slug !== excludeSlug)
    .map((row): RelatedChoice => {
      const checked = checkTourDraft({ ...(row.content as object), slug: row.slug });
      const tour = checked.ok ? checked.tour : null;
      return {
        slug: row.slug,
        title: row.title || row.slug,
        kind: tour?.type === "experience" ? "Experience" : "Tour",
        draft: row.status !== "published",
        length: tour ? lengthGroupOf(tour.duration) : null,
        destinations: tour?.destinations ?? [],
        themes: tour ? [...new Set([...tour.themes, ...tour.thingsThemes])] : [],
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title));
}
