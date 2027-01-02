import "server-only";
import { withoutEmptyText } from "@/features/admin-shell/article-text";
import { splitLinkSections } from "@/content/links/link-sections";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { getLegacyPage, legacyPageUrls } from "@/content/pages";
import { blogPath } from "@/content/blog/slugs";
import { cabPath } from "@/content/cabs/slugs";
import { tourCardSlugs } from "@/content/blog/schema";
import { FIXED_PAGE_CATEGORIES, isMovedCategory, type PageCategory } from "@/content/pages/categories";
import { PAGE_PATH_PATTERN, pageSchema, type Page } from "@/content/pages/schema";
import { taxiPageBox } from "@/content/cab-booking/taxi-pages";
import { splitBadges } from "@/content/pages/taxi-badges";
import { accountPaths, servedPaths } from "@/content/served-paths";
import { recordAudit } from "@/features/audit/server/audit.service";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { BLOG_TAG } from "@/features/blog/server/blog.service";
import { CAB_PAGES_TAG } from "@/features/cabs/server/cab-pages.service";
import { REDIRECTS_TAG } from "@/features/redirects/server/redirects.service";
import type { Prisma } from "@/generated/prisma/client";
import { assertCanChange, hasPermission } from "@/server/auth/permissions";
import { contentChanges } from "@/server/content/content-changes";
import { ifUnchanged } from "@/server/content/if-unchanged";
import { isUuid } from "@/server/db/ids";
import { containsAny, pagedList } from "@/server/db/paged-list";
import { getDb } from "@/server/db/prisma";
import { isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import { ApiError } from "@/server/utils/api-error";
import type { ListQuery, Paged } from "@/server/utils/list-query";
import homeSnapshot from "@/content/home.snapshot.json";
import { getHomeSettings } from "@/features/settings/server/settings.service";
import {
  checkPage,
  checkPageDraft,
  createPageSchema,
  issueFields,
  pageAddressSchema,
  PAGE_STATUS_LIST,
  pageStatusSchema,
  savePageSchema,
  type AdminPageStatus,
} from "../pages-admin.schema";
import type { AdminPage, AdminPageRow, PageBacklinks, PageLinkOptions } from "../pages-admin.types";

const home = homeSnapshot;

/**
 * Old-site pages that moved into the database (MOVE_PLAN.md): what the website reads.
 * Stored in PostgreSQL (`pages`, via Prisma): `path`, `layout`, `category` and `status`
 * are columns, the rest of the page is one JSON column (`content`), checked by zod
 * (`pageSchema`) on every read.
 *
 * Pages of the categories that haven't moved yet still come from their JSON files
 * (src/content/pages.ts); src/content/pages/categories.ts says which is which.
 *
 * Website reads are cached ("use cache") and tagged `pages`. The cache refreshes itself
 * every hour, which picks up the import script; the admin (phase 1B) will expire the tag
 * on every save. Tour cards on a page are not part of this cache: they are read from the
 * tours (tagged `tours`) when the page renders, so a tour's new price shows at once.
 */

/** Cache tag on every website read of pages. */
export const PAGES_TAG = "pages";


/** One published page, or null (unknown address, draft, or data that fails the check). */
export async function getPage(path: string): Promise<Page | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(PAGES_TAG);
  if (path.length > 160 || !PAGE_PATH_PATTERN.test(path)) return null;
  const row = await getDb().page.findUnique({
    where: { path, status: "published" },
    select: { path: true, layout: true, category: true, content: true },
  });
  return row ? parse(row) : null;
}

/** Addresses of every published page, in category order. */
export async function listLivePagePaths(): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(PAGES_TAG);
  const rows = await getDb().page.findMany({
    where: { status: "published" },
    select: { path: true },
    orderBy: [{ category: "asc" }, { sortOrder: "asc" }, { id: "asc" }],
  });
  return rows.map((r) => r.path);
}

/**
 * Addresses of pages that exist but aren't published: old-site pages and, since the taxi
 * pages (decision T4), cab pages (/cars/…). Cards and link-list items that point to them
 * are left out on every page (decision 10.3), so no link leads to a 404.
 */
export async function listHiddenPagePaths(): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(PAGES_TAG, CAB_PAGES_TAG, BLOG_TAG);
  const db = getDb();
  const [pages, cabs, posts] = await Promise.all([
    db.page.findMany({ where: { status: { not: "published" } }, select: { path: true } }),
    db.cabPage.findMany({ where: { status: { not: "published" } }, select: { slug: true } }),
    db.blogPost.findMany({ where: { status: { not: "published" } }, select: { slug: true } }),
  ]);
  return [...pages.map((r) => r.path), ...cabs.map((r) => cabPath(r.slug)), ...posts.map((r) => blogPath(r.slug))];
}

/** A published page on the home page's photo-card rows: its card, the rows it ticks, and when it was added. */
export type HomeRowPage = { path: string; title: string; image: string | null; rows: string[]; createdAt: string; ownTitle: string | null; ownImage: string | null };

/**
 * Every published page that ticks a home photo-card row (`home.rows`, decided 15 Dec 2026),
 * with its card: its own short title and photo if set, else its title and hero photo. Reads
 * only those few fields, not whole pages (the test database's transfer is limited).
 */
export async function listHomeRowPages(): Promise<HomeRowPage[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(PAGES_TAG);
  const rows = await getDb().$queryRaw<{ path: string; title: string | null; hero: string | null; home: unknown; created_at: Date }[]>`
    select path, content->>'title' as title, content->'hero'->>'src' as hero, content->'home' as home, created_at
    from pages
    where status = 'published' and jsonb_typeof(content->'home'->'rows') = 'array' and jsonb_array_length(content->'home'->'rows') > 0`;
  return rows.flatMap((r) => {
    const home = pageSchema.shape.home.safeParse(r.home);
    if (!home.success || !home.data || !r.title) return [];
    return [{ path: r.path, title: home.data.title ?? r.title, image: home.data.image ?? r.hero ?? null, rows: home.data.rows, createdAt: r.created_at.toISOString(), ownTitle: home.data.title ?? null, ownImage: home.data.image ?? null }];
  });
}

// ─── Admin ───────────────────────────────────────────────────────────────────
// Each function checks the user's permission itself: pages:view to read, pages:edit to
// change (publishing and moving are part of edit). Errors are ApiError (403, 404, 409,
// 422 with field errors); the API routes turn them into replies.

type StoredPage = {
  id: string;
  path: string;
  layout: string;
  category: string;
  status: string;
  locked: boolean;
  content: unknown;
  createdById: string | null;
  updatedByName: string | null;
  createdAt: Date;
  updatedAt: Date;
};

/** What is stored in `content`: the page without the parts kept in their own columns. */
type PageContent = Omit<Page, "path" | "layout" | "category">;

/** Plain JSON (checked by zod) as Prisma's JSON input type. */
const asJson = (content: object) => content as unknown as Prisma.InputJsonValue;

const statusOf = (s: string): AdminPageStatus => ((PAGE_STATUS_LIST as readonly string[]).includes(s) ? (s as AdminPageStatus) : "draft");

/**
 * One page of pages for the admin list, in category order, without the fixed company
 * and legal pages (they have their own screen). `kind` narrows it to one category; the
 * status counts then count that category only, and `kinds` counts every category
 * ("all" too). Search: address or title.
 */
export async function listPagesAdmin(
  user: SessionUser,
  query: ListQuery<AdminPageStatus>,
  kind: PageCategory | null = null,
): Promise<Paged<AdminPageRow> & { kinds: Record<string, number> }> {
  if (!hasPermission(user, "pages:view")) throw ApiError.forbidden();
  const db = getDb();
  // The company and legal pages have their own screen; the locked taxi pages stay in this list.
  const ofKind = kind ? { category: kind } : { category: { notIn: [...FIXED_PAGE_CATEGORIES] } };
  const where = {
    ...ofKind,
    ...(query.status !== "all" ? { status: query.status } : {}),
    ...containsAny(query.q, ["path", "title"]),
  };
  // Declared on its own: Prisma's groupBy types can't be inferred from pagedList's parameter.
  const countByStatus = () => db.page.groupBy({ by: ["status"], where: ofKind, _count: { _all: true } });
  const countByKind = () => db.page.groupBy({ by: ["category"], where: { category: { notIn: [...FIXED_PAGE_CATEGORIES] } }, _count: { _all: true } });
  const list = pagedList({
    query,
    statuses: PAGE_STATUS_LIST,
    page: ({ skip, take }) =>
      Promise.all([
        db.page.findMany({ where, orderBy: [{ category: "asc" }, { sortOrder: "asc" }, { id: "asc" }], skip, take }),
        db.page.count({ where }),
      ]),
    countByStatus,
    toItem: toRow,
  });
  const [result, grouped] = await Promise.all([list, countByKind()]);
  const kinds: Record<string, number> = { all: 0 };
  for (const g of grouped) {
    kinds[g.category] = g._count._all;
    kinds.all! += g._count._all;
  }
  return { ...result, kinds };
}

/** The fixed company and legal pages, for their own screen. */
export async function listFixedPagesAdmin(user: SessionUser): Promise<AdminPageRow[]> {
  if (!hasPermission(user, "pages:view")) throw ApiError.forbidden();
  const rows = await getDb().page.findMany({ where: { category: { in: [...FIXED_PAGE_CATEGORIES] } }, orderBy: [{ category: "asc" }, { sortOrder: "asc" }, { id: "asc" }] });
  return rows.map(toRow);
}

/** How many of the Pages list's pages are published and how many are drafts, for the dashboard. */
export async function pageCounts(user: SessionUser): Promise<{ published: number; draft: number }> {
  if (!hasPermission(user, "pages:view")) throw ApiError.forbidden();
  const db = getDb();
  const [published, draft] = await Promise.all([
    db.page.count({ where: { status: "published", category: { notIn: [...FIXED_PAGE_CATEGORIES] } } }),
    db.page.count({ where: { status: "draft", category: { notIn: [...FIXED_PAGE_CATEGORIES] } } }),
  ]);
  return { published, draft };
}

/**
 * What the editor's pickers offer: every tour (drafts too, marked) for the tour cards.
 * Needs pages:view only, so editing pages doesn't need tour access.
 */
export async function pageLinkOptions(user: SessionUser): Promise<PageLinkOptions> {
  if (!hasPermission(user, "pages:view")) throw ApiError.forbidden();
  const rows = await getDb().tour.findMany({ select: { slug: true, title: true, status: true }, orderBy: [{ title: "asc" }, { slug: "asc" }] });
  return { tours: rows.map((r) => ({ value: r.slug, label: `${r.title || r.slug}${r.status === "draft" ? " (draft)" : ""}` })) };
}

/** One page for the edit screen (drafts too), or 404. */
export async function getPageAdmin(user: SessionUser, id: string): Promise<AdminPage> {
  if (!hasPermission(user, "pages:view")) throw ApiError.forbidden();
  return toAdmin(await findById(id));
}

/**
 * Adds a new page as a draft. While the move is in phases (MOVE_PLAN.md) a new page can
 * only be of a category that has moved; the others still live in JSON.
 */
export async function createPage(user: SessionUser, raw: unknown): Promise<AdminPage> {
  if (!hasPermission(user, "pages:edit_own")) throw ApiError.forbidden();
  const body = createPageSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const draft = body.data.page as Partial<Page> | null;
  const category = draft?.category;
  if (!category || !isMovedCategory(category)) {
    throw ApiError.validation({ category: "Pages of this kind aren't in the database yet." });
  }
  if (FIXED_PAGE_CATEGORIES.includes(category)) {
    throw ApiError.validation({ category: "The company and legal pages are fixed: no new ones can be added." });
  }
  // Only taxi pages use the taxi layout; whatever the body says, it follows the category.
  const page = await checkPageForSave({ ...draft, layout: category === "taxi" ? "taxi" : "standard" }, { draft: true });
  await checkAddressFree(page.path, null);
  const db = getDb();

  const max = await db.page.aggregate({ where: { category: page.category }, _max: { sortOrder: true } });
  let row;
  try {
    row = await db.page.create({
      data: {
        path: page.path,
        layout: page.layout,
        category: page.category,
        status: "draft",
        locked: false,
        content: asJson(contentOf(page)),
        title: page.title,
        // A new page goes to the end of its category.
        sortOrder: (max._max.sortOrder ?? 0) + 10,
        createdById: user.id,
        updatedById: user.id,
        updatedByName: user.name,
      },
    });
  } catch (error) {
    // path is the only unique column a new page can clash on.
    if (isPrismaError(error, PRISMA_ERRORS.uniqueViolation)) throw ApiError.validation({ path: "A page with this address already exists." });
    throw error;
  }

  await recordAudit(user, {
    action: "page.create",
    target: { type: "page", id: row.id, label: page.title },
    changes: [{ field: "status", before: null, after: "draft" }],
  });
  // A draft isn't on the website: nothing to refresh.
  return toAdmin(row);
}

/**
 * Saves the whole page. Its address, category and layout stay as saved (the address
 * changes only through `changePageAddress`). `version` must match the saved record, so
 * two people editing at once can't silently overwrite each other (409 instead).
 */
export async function savePage(user: SessionUser, id: string, raw: unknown): Promise<AdminPage> {
  if (!hasPermission(user, "pages:edit_own")) throw ApiError.forbidden();
  const body = savePageSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const before = await findById(id);
  assertCanChange(user, "pages", before.createdById);
  const page = await checkPageForSave({ ...(body.data.page as object), path: before.path, layout: before.layout, category: before.category }, { draft: before.status !== "published" });
  const content = contentOf(page);
  const version = parseVersion(body.data.version);

  // Saved only if nobody saved since this version was read. No match → Prisma P2025.
  let row;
  try {
    row = await getDb().page.update({
      where: { id: before.id, updatedAt: version },
      data: { content: asJson(content), title: content.title, updatedById: user.id, updatedByName: user.name },
    });
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) throw savedByOthers();
    throw error;
  }

  const changes = contentChanges(before.content as Record<string, unknown>, content);
  if (changes.length) await recordAudit(user, { action: "page.update", target: { type: "page", id, label: content.title }, changes });
  if (before.status === "published") refreshPages();
  return toAdmin(row);
}

/**
 * Publishes or unpublishes. Unpublished: its address answers 404, and cards and
 * link-list items that point to it disappear from every page (decision 10.3). Fixed
 * pages (company and legal) can't be unpublished: the footer links to them.
 */
export async function setPageStatus(user: SessionUser, id: string, raw: unknown): Promise<AdminPage> {
  if (!hasPermission(user, "pages:edit_own")) throw ApiError.forbidden();
  const body = pageStatusSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const { status } = body.data;

  const before = await findById(id);
  assertCanChange(user, "pages", before.createdById);
  if (before.status === status) return toAdmin(before);
  if (status === "draft" && before.locked) throw ApiError.validation({ status: "This page is fixed (the footer links to it), so it can't be unpublished." });
  if (status === "published") {
    // Never publish something the website would refuse to show, or that shows missing tours.
    await checkPageForSave(fullPage(before), { message: "This page isn't ready to publish. Fill in the fields below first." });
  }

  const row = await ifUnchanged("page", getDb().page.update({ where: { id: before.id, updatedAt: before.updatedAt }, data: { status, updatedById: user.id, updatedByName: user.name } }));

  await recordAudit(user, {
    action: "page.update",
    target: { type: "page", id, label: titleOf(before) },
    changes: [{ field: "status", before: before.status, after: status }],
  });
  refreshPages();
  return toAdmin(row);
}

/**
 * Moves a page to a new address. The old address gets a 301 redirect to the new one,
 * and redirects that pointed at the old address now point at the new one (no chains).
 * Moving back to an address the page left earlier removes that address's redirect.
 * Fixed pages can't move.
 */
export async function changePageAddress(user: SessionUser, id: string, raw: unknown): Promise<AdminPage> {
  if (!hasPermission(user, "pages:edit_own")) throw ApiError.forbidden();
  const body = pageAddressSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const before = await findById(id);
  assertCanChange(user, "pages", before.createdById);
  if (before.locked) throw ApiError.validation({ path: "This page is fixed (the footer links to it), so its address can't change." });
  const version = parseVersion(body.data.version);
  const path = body.data.path.endsWith("/") ? body.data.path : `${body.data.path}/`;
  if (path === before.path) return toAdmin(before);

  // The same address rules as a whole page, then that the address is free.
  const checked = checkPage({ ...fullPage(before), path });
  if (!checked.ok && Object.keys(checked.fields).some((k) => k === "path")) throw ApiError.validation({ path: checked.fields.path! });
  // An address this page left earlier redirects here: it may take it back (the redirect goes).
  await checkAddressFree(path, before.id, before.path);

  const db = getDb();
  let row;
  let redirectId: string;
  try {
    [row, redirectId] = await db.$transaction(async (tx) => {
      const moved = await tx.page.update({
        where: { id: before.id, updatedAt: version },
        data: { path, updatedById: user.id, updatedByName: user.name },
      });
      const redirect = await tx.redirect.upsert({
        where: { fromPath: before.path },
        create: { fromPath: before.path, toPath: path, statusCode: 301, createdById: user.id, updatedById: user.id, updatedByName: user.name },
        update: { toPath: path, statusCode: 301, updatedById: user.id, updatedByName: user.name },
      });
      await tx.redirect.deleteMany({ where: { fromPath: path, toPath: before.path } });
      await tx.redirect.updateMany({ where: { toPath: before.path }, data: { toPath: path, updatedById: user.id, updatedByName: user.name } });
      return [moved, redirect.id] as const;
    });
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) throw savedByOthers();
    if (isPrismaError(error, PRISMA_ERRORS.uniqueViolation)) throw ApiError.validation({ path: "A page with this address already exists." });
    throw error;
  }

  const label = titleOf(before);
  await recordAudit(user, { action: "page.address_change", target: { type: "page", id, label }, changes: [{ field: "path", before: before.path, after: path }] });
  await recordAudit(user, {
    action: "redirect.create",
    target: { type: "redirect", id: redirectId, label: before.path },
    changes: [{ field: "to", before: null, after: path }],
  });
  refreshPages();
  revalidateTag(REDIRECTS_TAG, { expire: 0 });
  return toAdmin(row);
}

/**
 * Who links to a page, for the warning before it is unpublished: other pages (in the
 * database, drafts too, and those still in JSON) and the home page.
 */
export async function pageBacklinks(user: SessionUser, id: string): Promise<PageBacklinks> {
  if (!hasPermission(user, "pages:view")) throw ApiError.forbidden();
  const target = await findById(id);
  return backlinksTo(target.path, target.id);
}

/**
 * Who links to a cab page (/cars/<slug>/), for the warning before it is unpublished
 * (decision T4): the old-site pages link to cab pages, and those links are hidden once
 * it is unpublished. Needs cab_pages:view.
 */
export async function cabPageBacklinks(user: SessionUser, id: string): Promise<PageBacklinks> {
  if (!hasPermission(user, "cab_pages:view")) throw ApiError.forbidden();
  if (!isUuid(id)) throw ApiError.notFound("No cab page with this id.");
  const cab = await getDb().cabPage.findUnique({ where: { id }, select: { slug: true } });
  if (!cab) throw ApiError.notFound("No cab page with this id.");
  return backlinksTo(cabPath(cab.slug), null);
}

/** Who links to a blog post, for its "unpublish anyway?" warning. */
export async function blogPostBacklinks(user: SessionUser, id: string): Promise<PageBacklinks> {
  if (!hasPermission(user, "blog:view")) throw ApiError.forbidden();
  if (!isUuid(id)) throw ApiError.notFound("No blog post with this id.");
  const post = await getDb().blogPost.findUnique({ where: { id }, select: { slug: true } });
  if (!post) throw ApiError.notFound("No blog post with this id.");
  return backlinksTo(blogPath(post.slug), null);
}

/** Pages (database, drafts too, and still in JSON), blog posts and the home page whose links point at `target`. */
async function backlinksTo(target: string, exceptId: string | null): Promise<PageBacklinks> {
  const linksHere = (value: unknown) => JSON.stringify(value).includes(`"href":${JSON.stringify(target)}`);

  const pages: { path: string; title: string }[] = [];
  const rows = await getDb().page.findMany({ where: exceptId ? { id: { not: exceptId } } : {}, select: { path: true, title: true, content: true } });
  for (const r of rows) if (linksHere(r.content)) pages.push({ path: r.path, title: r.title });
  const posts = await getDb().blogPost.findMany({ select: { slug: true, title: true, content: true } });
  for (const r of posts) if (linksHere(r.content)) pages.push({ path: blogPath(r.slug), title: r.title });
  for (const url of legacyPageUrls()) {
    const legacy = await getLegacyPage(url);
    if (!legacy || !linksHere(legacy.blocks)) continue;
    const h1 = legacy.blocks.find((b) => b.type === "heading" && b.level === 1);
    pages.push({ path: url, title: h1 && "text" in h1 ? h1.text : legacy.seo.title });
  }
  pages.sort((a, b) => a.path.localeCompare(b.path));
  // The home page's cards and cab links (edited in the admin) and the footer's fixed links.
  return { pages, home: linksHere(await getHomeSettings()) || linksHere(home.footer) };
}

// ─── Admin helpers ───────────────────────────────────────────────────────────

/** After any change the website shows: its cached pages are dropped at once (the proxy's list within ~15 seconds). */
function refreshPages(): void {
  revalidateTag(PAGES_TAG, { expire: 0 });
}

/**
 * The checks every save and publish runs: the page's own data (zod), then that every
 * tour on it exists. `draft`: it may have empty boxes. Throws 422 with field errors.
 */
async function checkPageForSave(raw: unknown, { message, draft = false }: { message?: string; draft?: boolean } = {}): Promise<Page> {
  const checked = draft ? checkPageDraft(raw) : checkPage(raw);
  if (!checked.ok) throw ApiError.validation(checked.fields, message);
  const { blocks, body } = checked.value;
  const slugs = [...new Set([...blocks.flatMap((b) => (b.type === "tours" ? b.slugs : [])), ...(body ? tourCardSlugs(body.content) : [])])];
  if (slugs.length) {
    const found = new Set((await getDb().tour.findMany({ where: { slug: { in: slugs } }, select: { slug: true } })).map((t) => t.slug));
    const broken: Record<string, string> = {};
    blocks.forEach((b, i) => {
      if (b.type !== "tours") return;
      b.slugs.forEach((slug, j) => {
        if (!found.has(slug)) broken[`blocks.${i}.slugs.${j}`] = `No tour with the address "${slug}".`;
      });
    });
    const missingCard = body && tourCardSlugs(body.content).find((slug) => !found.has(slug));
    if (missingCard) broken.body = `No tour with the address "${missingCard}". Remove its card and choose again.`;
    if (Object.keys(broken).length) throw ApiError.validation(broken, message ?? "Some tours on this page don't exist.");
  }
  // Text boxes left empty in the form are not kept.
  return { ...checked.value, blocks: withoutEmptyText(blocks) };
}

/**
 * An address a page may take: not another page's, not a page still read from JSON or
 * one of this app's own routes, and not an old address that is redirected (the proxy
 * redirects first, so the page would never show).
 */
async function checkAddressFree(path: string, ownId: string | null, ownPath?: string): Promise<void> {
  // servedPaths: this app's own routes and the old-site pages still read from JSON.
  if (servedPaths.has(path) || accountPaths.has(path)) throw ApiError.validation({ path: "This address is already a page on the website." });
  const db = getDb();
  const other = await db.page.findUnique({ where: { path }, select: { id: true } });
  if (other && other.id !== ownId) throw ApiError.validation({ path: "A page with this address already exists." });
  const redirect = await db.redirect.findUnique({ where: { fromPath: path }, select: { toPath: true } });
  if (redirect && redirect.toPath !== ownPath) throw ApiError.validation({ path: `${path} is redirected to ${redirect.toPath}. Remove that redirect first, or choose another address.` });
}

function parseVersion(value: string): Date {
  const version = new Date(value);
  if (Number.isNaN(version.getTime())) throw ApiError.validation({ version: "Bad version. Reload the page and try again." });
  return version;
}

const savedByOthers = () =>
  ApiError.conflict("Someone else saved this page after you opened it. Reload the page to see their changes, then make yours again.");

async function findById(id: string): Promise<StoredPage> {
  if (!isUuid(id)) throw ApiError.notFound("No page with this id.");
  const row = await getDb().page.findUnique({ where: { id } });
  if (!row) throw ApiError.notFound("No page with this id.");
  return row;
}

/** The stored row as a whole page (columns and content together), unchecked. */
const fullPage = (p: StoredPage) => ({ ...(p.content as object), path: p.path, layout: p.layout, category: p.category });

const titleOf = (p: StoredPage) => String((p.content as { title?: unknown } | null)?.title ?? p.path);

function contentOf(page: Page): PageContent {
  const content: Partial<Page> = { ...page };
  delete content.path;
  delete content.layout;
  delete content.category;
  return content as PageContent;
}

function toRow(p: StoredPage): AdminPageRow {
  return {
    id: p.id,
    path: p.path,
    title: titleOf(p),
    category: p.category as PageCategory,
    status: statusOf(p.status),
    locked: p.locked,
    updatedAt: p.updatedAt.toISOString(),
    updatedBy: p.updatedByName,
  };
}

function toAdmin(p: StoredPage): AdminPage {
  // The editor gets the data even if it fails the check (e.g. hand-edited), so it can be fixed.
  const raw = fullPage(p);
  const checked = checkPageDraft(raw);
  const page = checked.ok ? checked.value : (raw as Page);
  // A taxi page with no booking box of its own shows the old fixed one: the form starts from it.
  const fixedBox = page.layout === "taxi" && !page.bookingBox ? (taxiPageBox(page.path) as Page["bookingBox"]) : undefined;
  // A taxi page saved before its labels had their own box: the form starts from its first short
  // lines, moved into the Labels box (saving then keeps them there).
  const moved = page.layout === "taxi" && !page.badges && Array.isArray(page.blocks) ? splitBadges(page.blocks) : null;
  // A page saved before the Links section existed: its last headings with links start there (29 Dec 2026).
  const linked = !page.linkSections && !page.body && Array.isArray(page.blocks) ? splitLinkSections(moved?.blocks ?? page.blocks) : null;
  return {
    id: p.id,
    slug: p.path,
    status: statusOf(p.status),
    locked: p.locked,
    page: { ...page, ...(fixedBox && { bookingBox: fixedBox }), ...(moved && { badges: moved.badges, blocks: moved.blocks }), ...(linked && { blocks: linked.blocks, linkSections: linked.sections }) },
    // The "someone else saved first" check sends this back with the next save.
    version: p.updatedAt.toISOString(),
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    updatedBy: p.updatedByName,
    createdById: p.createdById,
  };
}

/** The stored row checked against the schema; null (and logged) if it fails. */
function parse(row: { path: string; layout: string; category: string; content: unknown }): Page | null {
  const parsed = pageSchema.safeParse({ ...(row.content as object), path: row.path, layout: row.layout, category: row.category });
  if (parsed.success) return parsed.data;
  // Saved data is checked on every save, so this means someone edited the database by hand.
  const issues = Object.fromEntries(parsed.error.issues.slice(0, 10).map((i) => [i.path.join("."), i.message]));
  console.error(`[pages] "${row.path}" fails the page check and is hidden:`, issues);
  return null;
}
