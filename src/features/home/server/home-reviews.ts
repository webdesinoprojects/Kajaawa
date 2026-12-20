import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { cabPath } from "@/content/cabs/slugs";
import { tourPath } from "@/content/tours/slugs";
import { packagePath } from "@/features/cab-booking/search";
import { CAB_FARES_TAG, getCabFares } from "@/features/cab-booking/server/cab-fares.service";
import { CAB_PAGES_TAG } from "@/features/cabs/server/cab-pages.service";
import { EXPERIENCES_TAG } from "@/features/experiences/server/experiences.service";
import { REVIEWS_TAG } from "@/features/reviews/server/reviews.service";
import type { HubReview } from "@/features/reviews/reviews.types";
import { TOURS_TAG } from "@/features/tours/server/tours.service";
import { getDb } from "@/server/db/prisma";

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/**
 * The home page's reviews band (client request, 19 Dec 2026): every published review in
 * Admin → Reviews, newest first (undated ones after, in the order they were added), like the
 * destination pages. A review of a tour, experience, cab page or taxi package shows only
 * while that page is published, with a link to it; general reviews always show. Cached;
 * changes to reviews, tours, cab pages or cab fares expire it.
 */
export async function getHomeReviews(): Promise<HubReview[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(REVIEWS_TAG, TOURS_TAG, EXPERIENCES_TAG, CAB_PAGES_TAG, CAB_FARES_TAG);
  const db = getDb();
  const published = { status: "published" as const };
  const [rows, tours, experiences, cabs, fares] = await Promise.all([
    db.review.findMany({ where: published, orderBy: [{ date: { sort: "desc", nulls: "last" } }, { createdAt: "asc" }, { id: "asc" }] }),
    db.tour.findMany({ where: published, select: { slug: true, title: true } }),
    // Experiences not moved into the tour list yet (18 Dec 2026); moved ones are tours.
    db.experience.findMany({ where: published, select: { slug: true, title: true } }),
    db.cabPage.findMany({ where: published, select: { slug: true, title: true } }),
    getCabFares(),
  ]);
  const tourTitles = new Map(tours.map((t) => [t.slug, t.title || t.slug]));
  const pages: Record<string, Map<string, { title: string; href: string }>> = {
    tour: new Map(tours.map((t) => [t.slug, { title: t.title || t.slug, href: tourPath(t.slug) }])),
    // An experience's address is /tours/<slug>/ too; a moved one is found among the tours.
    experience: new Map([
      ...experiences.map((e) => [e.slug, { title: e.title || e.slug, href: tourPath(e.slug) }] as const),
      ...[...tourTitles].map(([slug, title]) => [slug, { title, href: tourPath(slug) }] as const),
    ]),
    cab: new Map(cabs.map((c) => [c.slug, { title: c.title || c.slug, href: cabPath(c.slug) }])),
    taxi: new Map(fares.catalog.packages.map((p) => [p.slug, { title: p.title, href: packagePath(p.slug) }])),
  };
  return rows.flatMap((r) => {
    const page = r.subject === "general" || !r.subjectSlug ? undefined : pages[r.subject]?.get(r.subjectSlug);
    // A review of a page that isn't published (or no longer exists) waits until it is.
    if (r.subject !== "general" && !page) return [];
    return [
      {
        id: r.id,
        name: r.name,
        from: r.place,
        date: r.date ? isoDay(r.date) : "",
        rating: r.rating,
        text: r.text,
        ...(page && { tour: page }),
      },
    ];
  });
}
