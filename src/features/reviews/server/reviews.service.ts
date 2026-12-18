import "server-only";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import type { Review as PageReview } from "@/content/experiences/schema";
import { reviewSchema, SUBJECT_NOUN, type Review } from "@/content/reviews/schema";
import { recordAudit } from "@/features/audit/server/audit.service";
import type { AuditChange } from "@/features/audit/audit.types";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import { hasPermission } from "@/server/auth/permissions";
import { isUuid } from "@/server/db/ids";
import { containsAny, pagedList } from "@/server/db/paged-list";
import { getDb } from "@/server/db/prisma";
import { isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import { ApiError } from "@/server/utils/api-error";
import { PAGE_SIZE, type ListQuery, type Paged } from "@/server/utils/list-query";
import { createReviewSchema, REVIEW_STATUS_LIST, saveReviewSchema } from "../reviews-admin.schema";
import type { AdminReview, ReviewChoice, ReviewFormOptions } from "../reviews-admin.types";
import type { HubReview } from "../reviews.types";
import type { ReviewStatus } from "@/content/reviews/schema";

/**
 * Reviews (decided 15 Dec 2026): written once in Admin → Reviews, each about one tour, one
 * experience, or Kajaawa in general (which then ticks destinations). Stored in PostgreSQL
 * (`reviews`), checked by zod (`reviewSchema`) on every save.
 *
 * Each admin function checks the user's permission itself: reviews:view to read,
 * reviews:edit to change. Errors are ApiError (403, 404, 409, 422 with field errors).
 * The website's pages read them from a later step; every change already expires the
 * `reviews` cache tag they will use.
 */

/** Cache tag on every website read of reviews. */
export const REVIEWS_TAG = "reviews";

const SLUG = /^[a-z0-9-]+$/;

/**
 * The shown reviews of one tour or experience, for its page (/tours/<slug>/), in the shape
 * the page's review list reads. Newest first; undated ones (the old site's) after, in the
 * order they were added. Drafts don't matter here: the page itself only exists once
 * published. Cached; every change in Admin → Reviews expires it.
 */
export async function getPageReviews(subject: "tour" | "experience" | "cab" | "taxi", slug: string): Promise<PageReview[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(REVIEWS_TAG);
  if (!SLUG.test(slug)) return [];
  const rows = await getDb().review.findMany({
    where: { status: "published", subject, subjectSlug: slug },
    orderBy: [{ date: { sort: "desc", nulls: "last" } }, { createdAt: "asc" }, { id: "asc" }],
  });
  return rows.map((r) => ({
    name: r.name,
    // The page's list shows "" as no date (the old site's reviews had none).
    date: r.date ? isoDay(r.date) : "",
    rating: r.rating,
    text: r.text,
    ...(r.place && { country: r.place }),
    ...(r.packageName && { packageName: r.packageName }),
    ...(r.reply && r.replyDate && { reply: { date: isoDay(r.replyDate), text: r.reply } }),
  }));
}

/** A page's star rating from its shown reviews: their average (1 decimal) and how many. */
export type PageRating = { average: number; count: number };

/**
 * Every tour's, experience's, cab page's and taxi package's rating from its shown reviews
 * (client decision, 18 Dec 2026: the one star number is the average of the reviews; none =
 * no stars anywhere), keyed "<subject>:<slug>". One small query for the whole site, cached;
 * every change in Admin → Reviews (or a tour's Reviews section) expires it.
 */
export async function getPageRatings(): Promise<Record<string, PageRating>> {
  "use cache";
  cacheLife("hours");
  cacheTag(REVIEWS_TAG);
  const groups = await getDb().review.groupBy({
    by: ["subject", "subjectSlug"],
    where: { status: "published", subjectSlug: { not: null } },
    _avg: { rating: true },
    _count: { _all: true },
  });
  return Object.fromEntries(groups.map((g) => [`${g.subject}:${g.subjectSlug}`, { average: Math.round((g._avg.rating ?? 0) * 10) / 10, count: g._count._all }]));
}

/**
 * A destination page's reviews (decided 15 Dec 2026): the shown reviews of the tours and
 * experiences `items` (the ones that page lists), plus the general reviews that tick the
 * destination. Newest first; undated ones after, in the order they were added. Cached;
 * every change in Admin → Reviews expires it.
 */
export async function getHubReviews(destination: string, items: { kind: "tour" | "experience"; slug: string; title: string; href: string }[]): Promise<HubReview[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(REVIEWS_TAG);
  if (!SLUG.test(destination)) return [];
  const slugs = (kind: "tour" | "experience") => items.filter((i) => i.kind === kind).map((i) => i.slug);
  const rows = await getDb().review.findMany({
    where: {
      status: "published",
      OR: [
        { subject: "general", destinations: { has: destination } },
        { subject: "tour", subjectSlug: { in: slugs("tour") } },
        { subject: "experience", subjectSlug: { in: slugs("experience") } },
      ],
    },
    orderBy: [{ date: { sort: "desc", nulls: "last" } }, { createdAt: "asc" }, { id: "asc" }],
  });
  const byKey = new Map(items.map((i) => [`${i.kind}:${i.slug}`, i]));
  return rows.map((r) => {
    const item = r.subject === "general" ? undefined : byKey.get(`${r.subject}:${r.subjectSlug}`);
    return {
      id: r.id,
      name: r.name,
      from: r.place,
      date: r.date ? isoDay(r.date) : "",
      rating: r.rating,
      text: r.text,
      ...(item && { tour: { title: item.title, href: item.href } }),
    };
  });
}

/**
 * The Cabs page's reviews (decided 17 Dec 2026): the shown reviews of the cab pages and taxi
 * packages `items` (the ones that tick the destination), nothing else: no tour, experience or
 * general reviews. Newest first; undated ones after, in the order they were added. Cached;
 * every change in Admin → Reviews expires it.
 */
export async function getCabHubReviews(items: { kind: "cab" | "taxi"; slug: string; title: string; href: string }[]): Promise<HubReview[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(REVIEWS_TAG);
  if (!items.length) return [];
  const slugs = (kind: "cab" | "taxi") => items.filter((i) => i.kind === kind).map((i) => i.slug);
  const rows = await getDb().review.findMany({
    where: { status: "published", OR: [{ subject: "cab", subjectSlug: { in: slugs("cab") } }, { subject: "taxi", subjectSlug: { in: slugs("taxi") } }] },
    orderBy: [{ date: { sort: "desc", nulls: "last" } }, { createdAt: "asc" }, { id: "asc" }],
  });
  const byKey = new Map(items.map((i) => [`${i.kind}:${i.slug}`, i]));
  return rows.map((r) => {
    const item = byKey.get(`${r.subject}:${r.subjectSlug}`);
    return {
      id: r.id,
      name: r.name,
      from: r.place,
      date: r.date ? isoDay(r.date) : "",
      rating: r.rating,
      text: r.text,
      ...(item && { tour: { title: item.title, href: item.href } }),
    };
  });
}

/** How many reviews a tour, experience, cab page or taxi package has, for the note in its editor. */
export async function reviewCountsFor(subject: "tour" | "experience" | "cab" | "taxi", slug: string): Promise<{ shown: number; hidden: number }> {
  const groups = await getDb().review.groupBy({ by: ["status"], where: { subject, subjectSlug: slug }, _count: { _all: true } });
  const count = (status: ReviewStatus) => groups.find((g) => g.status === status)?._count._all ?? 0;
  return { shown: count("published"), hidden: count("hidden") };
}

/**
 * Every review (shown and hidden) of one tour or experience, for the Reviews section in
 * its editor (18 Dec 2026), in the order its page shows them.
 */
export async function reviewsForSubjectAdmin(user: SessionUser, subject: "tour" | "experience", slug: string): Promise<AdminReview[]> {
  if (!hasPermission(user, "reviews:view")) throw ApiError.forbidden();
  const rows = await getDb().review.findMany({
    where: { subject, subjectSlug: slug },
    orderBy: [{ date: { sort: "desc", nulls: "last" } }, { createdAt: "asc" }, { id: "asc" }],
  });
  const names = await namesFor(rows);
  return rows.map((r) => toAdmin(r, names));
}

type StoredReview = {
  id: string;
  status: ReviewStatus;
  subject: Review["subject"];
  subjectSlug: string | null;
  destinations: string[];
  name: string;
  place: string;
  date: Date | null;
  rating: number;
  text: string;
  packageName: string;
  reply: string;
  replyDate: Date | null;
  updatedByName: string | null;
  createdAt: Date;
  updatedAt: Date;
};

/** The names a review's "about" line needs, by address. */
type Names = { tours: Map<string, string>; experiences: Map<string, string>; cabs: Map<string, string>; taxis: Map<string, string>; destinations: Map<string, string> };

/** One page of reviews for the admin list, newest first, with a count per tab. Search: name, place, text or the tour's address. */
export async function listReviewsAdmin(user: SessionUser, query: ListQuery<ReviewStatus>): Promise<Paged<AdminReview>> {
  if (!hasPermission(user, "reviews:view")) throw ApiError.forbidden();
  const db = getDb();
  const where = {
    ...(query.status !== "all" ? { status: query.status } : {}),
    ...containsAny(query.q, ["name", "place", "text", "subjectSlug"]),
  };
  const countByStatus = () => db.review.groupBy({ by: ["status"], _count: { _all: true } });
  const [rows, total] = await Promise.all([
    db.review.findMany({ where, orderBy: [{ date: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }, { id: "asc" }], skip: (query.page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    db.review.count({ where }),
  ]);
  const names = await namesFor(rows);
  return pagedList({
    query,
    statuses: REVIEW_STATUS_LIST,
    page: async () => [rows, total],
    countByStatus: async () => (await countByStatus()).map((g) => ({ status: g.status, _count: g._count })),
    toItem: (r) => toAdmin(r, names),
  });
}

/** One review for the edit screen, or 404. */
export async function getReviewAdmin(user: SessionUser, id: string): Promise<AdminReview> {
  if (!hasPermission(user, "reviews:view")) throw ApiError.forbidden();
  const row = await findById(id);
  return toAdmin(row, await namesFor([row]));
}

/** Whether a stored tour is of type "experience" (18 Dec 2026). */
const isExperienceType = (content: unknown) => (content as { type?: unknown } | null)?.type === "experience";

/**
 * The form's pickers: every tour, experience and destination (drafts marked), A–Z. Read
 * here rather than through the tours and experiences services, so someone allowed only
 * reviews can still pick one.
 */
export async function reviewFormOptions(user: SessionUser): Promise<ReviewFormOptions> {
  if (!hasPermission(user, "reviews:view")) throw ApiError.forbidden();
  const db = getDb();
  const [tours, experiences, cabs, taxis, destinations] = await Promise.all([
    db.tour.findMany({ select: { slug: true, title: true, status: true, content: true }, orderBy: [{ title: "asc" }, { slug: "asc" }] }),
    db.experience.findMany({ select: { slug: true, title: true, status: true }, orderBy: [{ title: "asc" }, { slug: "asc" }] }),
    db.cabPage.findMany({ select: { slug: true, title: true, status: true }, orderBy: [{ title: "asc" }, { slug: "asc" }] }),
    db.taxiPackage.findMany({ select: { slug: true, title: true, status: true }, orderBy: [{ title: "asc" }, { slug: "asc" }] }),
    db.destination.findMany({ select: { slug: true, name: true, status: true }, orderBy: [{ name: "asc" }, { slug: "asc" }] }),
  ]);
  const choice = (slug: string, name: string, status: string): ReviewChoice => ({ value: slug, label: `${name || slug}${status === "draft" ? " (draft)" : ""}` });
  return {
    // One tour list since 18 Dec 2026: a tour of type "experience" keeps its reviews filed as an
    // experience's; one not moved yet comes from its own table (never both).
    tours: tours.filter((t) => !isExperienceType(t.content)).map((t) => choice(t.slug, t.title, t.status)),
    experiences: [
      ...tours.filter((t) => isExperienceType(t.content)).map((t) => choice(t.slug, t.title, t.status)),
      ...experiences.filter((e) => !tours.some((t) => t.slug === e.slug)).map((e) => choice(e.slug, e.title, e.status)),
    ].sort((a, b) => a.label.localeCompare(b.label)),
    cabs: cabs.map((c) => choice(c.slug, c.title, c.status)),
    taxis: taxis.map((t) => choice(t.slug, t.title, t.status)),
    destinations: destinations.map((d) => choice(d.slug, d.name, d.status)),
  };
}

/** Adds a review. */
export async function createReview(user: SessionUser, raw: unknown): Promise<AdminReview> {
  if (!hasPermission(user, "reviews:edit")) throw ApiError.forbidden();
  const body = createReviewSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const review = await checkForSave(body.data.review);

  const row = await getDb().review.create({ data: { ...toRow(review), updatedById: user.id, updatedByName: user.name } });
  const names = await namesFor([row]);
  await recordAudit(user, {
    action: "review.create",
    target: { type: "review", id: row.id, label: auditLabel(row) },
    changes: [
      { field: "about", before: null, after: aboutText(row, names) },
      { field: "rating", before: null, after: `${row.rating}★` },
    ],
  });
  refresh();
  return toAdmin(row, names);
}

/** Changes a review. `version` must match, or 409. */
export async function saveReview(user: SessionUser, id: string, raw: unknown): Promise<AdminReview> {
  if (!hasPermission(user, "reviews:edit")) throw ApiError.forbidden();
  const body = saveReviewSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const before = await findById(id);
  const review = await checkForSave(body.data.review);
  const version = new Date(body.data.version);
  if (Number.isNaN(version.getTime())) throw ApiError.validation({ version: "Bad version. Reload the page and try again." });

  let row;
  try {
    row = await getDb().review.update({ where: { id: before.id, updatedAt: version }, data: { ...toRow(review), updatedById: user.id, updatedByName: user.name } });
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) {
      throw ApiError.conflict("Someone else saved this review after you opened it. Reload the page to see their changes, then make yours again.");
    }
    throw error;
  }

  const names = await namesFor([before, row]);
  const changes = diff(before, row, names);
  if (changes.length) await recordAudit(user, { action: "review.update", target: { type: "review", id, label: auditLabel(row) }, changes });
  refresh();
  return toAdmin(row, names);
}

/** Deletes a review for good. Hiding it (status "hidden") keeps it instead. */
export async function deleteReview(user: SessionUser, id: string): Promise<void> {
  if (!hasPermission(user, "reviews:edit")) throw ApiError.forbidden();
  const before = await findById(id);
  try {
    await getDb().review.delete({ where: { id: before.id } });
  } catch (error) {
    // Already deleted by someone else: the result is the same.
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) return;
    throw error;
  }
  const names = await namesFor([before]);
  await recordAudit(user, {
    action: "review.delete",
    target: { type: "review", id, label: auditLabel(before) },
    changes: [
      { field: "about", before: aboutText(before, names), after: null },
      { field: "text", before: before.text, after: null },
    ],
  });
  refresh();
}

function refresh(): void {
  revalidateTag(REVIEWS_TAG, { expire: 0 });
}

/**
 * The checks every save runs: the review's own data (zod), then that its tour or
 * experience exists (drafts allowed: the review waits until it is published). A ticked
 * destination that no longer exists comes off quietly, as on tours.
 */
async function checkForSave(raw: unknown): Promise<Review> {
  const parsed = reviewSchema.safeParse(raw);
  if (!parsed.success) throw ApiError.validation(issueFields(parsed.error));
  const review = parsed.data;
  const db = getDb();
  if (review.subject !== "general" && review.subjectSlug) {
    const where = { where: { slug: review.subjectSlug }, select: { id: true } };
    const found =
      review.subject === "tour" ? await db.tour.findUnique(where)
      // An experience lives in the tour list since 18 Dec 2026 (type "experience"); one not moved yet in its own table.
      : review.subject === "experience" ? ((await db.tour.findUnique(where)) ?? (await db.experience.findUnique(where)))
      : review.subject === "cab" ? await db.cabPage.findUnique(where)
      : await db.taxiPackage.findUnique(where);
    if (!found) throw ApiError.validation({ subjectSlug: `This ${SUBJECT_NOUN[review.subject]} no longer exists. Pick another.` });
  }
  const ticked = [...new Set(review.destinations)];
  const existing = ticked.length ? new Set((await db.destination.findMany({ where: { slug: { in: ticked } }, select: { slug: true } })).map((d) => d.slug)) : new Set<string>();
  return { ...review, destinations: ticked.filter((s) => existing.has(s)), replyDate: review.reply ? review.replyDate : null };
}

const toDate = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

function toRow(r: Review) {
  return {
    status: r.status,
    subject: r.subject,
    subjectSlug: r.subject === "general" ? null : r.subjectSlug,
    destinations: r.subject === "general" ? r.destinations : [],
    name: r.name,
    place: r.place,
    date: r.date ? toDate(r.date) : null,
    rating: r.rating,
    text: r.text,
    packageName: r.packageName,
    reply: r.reply,
    replyDate: r.reply && r.replyDate ? toDate(r.replyDate) : null,
  };
}

/** The tour, experience, cab page, taxi package and destination names these reviews mention. */
async function namesFor(rows: Pick<StoredReview, "subject" | "subjectSlug" | "destinations">[]): Promise<Names> {
  const slugs = (kind: Review["subject"]) => [...new Set(rows.filter((r) => r.subject === kind && r.subjectSlug).map((r) => r.subjectSlug!))];
  const dests = [...new Set(rows.flatMap((r) => r.destinations))];
  const db = getDb();
  const [tours, experiences, cabs, taxis, destinations] = await Promise.all([
    slugs("tour").length ? db.tour.findMany({ where: { slug: { in: slugs("tour") } }, select: { slug: true, title: true } }) : [],
    // Moved experiences are in `tours`; older ones in their own table (both looked up, tours win).
    slugs("experience").length
      ? Promise.all([
          db.experience.findMany({ where: { slug: { in: slugs("experience") } }, select: { slug: true, title: true } }),
          db.tour.findMany({ where: { slug: { in: slugs("experience") } }, select: { slug: true, title: true } }),
        ]).then(([old, moved]) => [...old, ...moved])
      : [],
    slugs("cab").length ? db.cabPage.findMany({ where: { slug: { in: slugs("cab") } }, select: { slug: true, title: true } }) : [],
    slugs("taxi").length ? db.taxiPackage.findMany({ where: { slug: { in: slugs("taxi") } }, select: { slug: true, title: true } }) : [],
    dests.length ? db.destination.findMany({ where: { slug: { in: dests } }, select: { slug: true, name: true } }) : [],
  ]);
  return {
    tours: new Map(tours.map((t) => [t.slug, t.title || t.slug])),
    experiences: new Map(experiences.map((e) => [e.slug, e.title || e.slug])),
    cabs: new Map(cabs.map((c) => [c.slug, c.title || c.slug])),
    taxis: new Map(taxis.map((t) => [t.slug, t.title || t.slug])),
    destinations: new Map(destinations.map((d) => [d.slug, d.name || d.slug])),
  };
}

/** "Tour · Camping at Dawki", "Experience · …", "Cab page · …", "Taxi package · …", "General · Meghalaya, Assam", "General · no destination ticked". */
function aboutText(r: Pick<StoredReview, "subject" | "subjectSlug" | "destinations">, names: Names): string {
  if (r.subject === "general") {
    const places = r.destinations.map((s) => names.destinations.get(s) ?? s);
    return `General · ${places.length ? places.join(", ") : "no destination ticked"}`;
  }
  const map = { tour: names.tours, experience: names.experiences, cab: names.cabs, taxi: names.taxis }[r.subject];
  const label = { tour: "Tour", experience: "Experience", cab: "Cab page", taxi: "Taxi package" }[r.subject];
  const slug = r.subjectSlug ?? "";
  return `${label} · ${map.get(slug) ?? `${slug} (no longer exists)`}`;
}

/** "Ananya R. (5★)": how the history names a review. */
const auditLabel = (r: Pick<StoredReview, "name" | "rating">) => `${r.name} (${r.rating}★)`;

function diff(before: StoredReview, after: StoredReview, names: Names): AuditChange[] {
  const changes: AuditChange[] = [];
  const push = (field: string, a: string, b: string) => {
    if (a !== b) changes.push({ field, before: a, after: b });
  };
  push("status", before.status, after.status);
  push("about", aboutText(before, names), aboutText(after, names));
  push("name", before.name, after.name);
  push("place", before.place, after.place);
  push("date", before.date ? isoDay(before.date) : "", after.date ? isoDay(after.date) : "");
  push("rating", `${before.rating}★`, `${after.rating}★`);
  push("text", before.text, after.text);
  push("package", before.packageName, after.packageName);
  push("reply", before.reply, after.reply);
  return changes;
}

async function findById(id: string): Promise<StoredReview> {
  if (!isUuid(id)) throw ApiError.notFound("No review with this id.");
  const row = await getDb().review.findUnique({ where: { id } });
  if (!row) throw ApiError.notFound("No review with this id.");
  return row;
}

function toAdmin(r: StoredReview, names: Names): AdminReview {
  return {
    id: r.id,
    status: r.status,
    subject: r.subject,
    subjectSlug: r.subjectSlug,
    destinations: r.destinations,
    name: r.name,
    place: r.place,
    date: r.date ? isoDay(r.date) : null,
    rating: r.rating,
    text: r.text,
    packageName: r.packageName,
    reply: r.reply,
    replyDate: r.replyDate ? isoDay(r.replyDate) : null,
    about: aboutText(r, names),
    version: r.updatedAt.toISOString(),
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    updatedBy: r.updatedByName,
  };
}
