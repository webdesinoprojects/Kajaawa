import "server-only";
import { revalidateTag } from "next/cache";
import { DESTINATION_POST_PAGES, tourCardSlugs, type BlogPost } from "@/content/blog/schema";
import { recordAudit } from "@/features/audit/server/audit.service";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import type { Prisma } from "@/generated/prisma/client";
import { assertCanChange, hasPermission } from "@/server/auth/permissions";
import { contentChanges } from "@/server/content/content-changes";
import { ifUnchanged } from "@/server/content/if-unchanged";
import { isUuid } from "@/server/db/ids";
import { containsAny, pagedList } from "@/server/db/paged-list";
import { assertNotRedirected } from "@/server/content/redirected-address";
import { blogPath } from "@/content/blog/slugs";
import { getDb } from "@/server/db/prisma";
import { isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import { ApiError } from "@/server/utils/api-error";
import type { ListQuery, Paged } from "@/server/utils/list-query";
import { BLOG_STATUS_LIST, checkPost, checkPostDraft, createPostSchema, postStatusSchema, savePostSchema, type AdminBlogStatus } from "../blog-admin.schema";
import type { AdminBlogPost, AdminBlogRow, BlogRowOption } from "../blog-admin.types";
import { BLOG_TAG } from "./blog.service";
import { getBlogCategories } from "@/features/settings/server/settings.service";

/**
 * Admin → Blog. Each function checks the user's permission itself: blog:view to read,
 * blog:edit to change (publishing and deleting are part of edit). Errors are ApiError
 * (403, 404, 409, 422 with field errors); the API routes turn them into replies.
 */

type StoredPost = {
  id: string;
  slug: string;
  status: string;
  content: unknown;
  createdById: string | null;
  updatedByName: string | null;
  updatedAt: Date;
};

type Content = Omit<BlogPost, "slug">;

const asJson = (content: Content) => content as unknown as Prisma.InputJsonValue;
const statusOf = (s: string): AdminBlogStatus => ((BLOG_STATUS_LIST as readonly string[]).includes(s) ? (s as AdminBlogStatus) : "draft");
/** The columns kept beside `content` for lists. */
const columns = (content: Content) => ({ title: content.title, publishedOn: new Date(content.publishedOn) });

/** One page of posts, newest date first, with a count per status. Search: title or address. */
export async function listPostsAdmin(user: SessionUser, query: ListQuery<AdminBlogStatus>): Promise<Paged<AdminBlogRow>> {
  if (!hasPermission(user, "blog:view")) throw ApiError.forbidden();
  const db = getDb();
  const where = { ...(query.status !== "all" ? { status: query.status } : {}), ...containsAny(query.q, ["slug", "title"]) };
  const countByStatus = () => db.blogPost.groupBy({ by: ["status"], _count: { _all: true } });
  return pagedList({
    query,
    statuses: BLOG_STATUS_LIST,
    page: ({ skip, take }) => Promise.all([db.blogPost.findMany({ where, orderBy: [{ publishedOn: "desc" }, { id: "desc" }], skip, take }), db.blogPost.count({ where })]),
    countByStatus,
    toItem: toRow,
  });
}

/** Every tour (drafts marked), A–Z: what the editor offers for tour cards and suggestions. */
export async function blogTourOptions(user: SessionUser): Promise<{ value: string; label: string }[]> {
  if (!hasPermission(user, "blog:view")) throw ApiError.forbidden();
  const rows = await getDb().tour.findMany({ select: { slug: true, title: true, status: true }, orderBy: [{ title: "asc" }, { slug: "asc" }] });
  return rows.map((r) => ({ value: r.slug, label: `${r.title || r.slug}${r.status === "draft" ? " (draft)" : ""}` }));
}

/**
 * Every post (drafts too) with its category, destinations and pages, for the destination
 * editor's itineraries and travel guides sections. Needs destinations:view.
 */
export async function blogRowOptions(user: SessionUser): Promise<BlogRowOption[]> {
  if (!hasPermission(user, "destinations:view")) throw ApiError.forbidden();
  const rows = await getDb().blogPost.findMany({ select: { id: true, slug: true, status: true, title: true, content: true }, orderBy: [{ publishedOn: "desc" }, { id: "desc" }] });
  return rows.map((r) => {
    const c = (r.content ?? {}) as Partial<BlogPost>;
    return {
      id: r.id,
      slug: r.slug,
      title: r.title || r.slug,
      ...(c.category && { category: c.category }),
      destinations: Array.isArray(c.destinations) ? c.destinations : [],
      showOn: Array.isArray(c.showOn) ? c.showOn : [...DESTINATION_POST_PAGES],
      draft: r.status !== "published",
      publishedOn: typeof c.publishedOn === "string" ? c.publishedOn : "",
    };
  });
}

/** One post for the edit screen or the preview (drafts too), or 404. */
export async function getPostAdmin(user: SessionUser, id: string): Promise<AdminBlogPost> {
  if (!hasPermission(user, "blog:view")) throw ApiError.forbidden();
  return toAdmin(await findById(id));
}

/** Adds a post as a draft. Its address (slug) can't be changed later. */
export async function createPost(user: SessionUser, raw: unknown): Promise<AdminBlogPost> {
  if (!hasPermission(user, "blog:edit_own")) throw ApiError.forbidden();
  const body = createPostSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const { slug, ...content } = await checkForSave(body.data.post, { draft: true });

  let row;
  try {
    row = await getDb().blogPost.create({ data: { slug, status: "draft", content: asJson(content), ...columns(content), createdById: user.id, updatedById: user.id, updatedByName: user.name } });
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERRORS.uniqueViolation)) throw ApiError.validation({ slug: "A post with this address already exists." });
    throw error;
  }
  await recordAudit(user, { action: "blog_post.create", target: { type: "blog_post", id: row.id, label: content.title }, changes: [{ field: "status", before: null, after: "draft" }] });
  return toAdmin(row);
}

/** Saves the whole post. `version` must match, so two people can't overwrite each other (409). */
export async function savePost(user: SessionUser, id: string, raw: unknown): Promise<AdminBlogPost> {
  if (!hasPermission(user, "blog:edit_own")) throw ApiError.forbidden();
  const body = savePostSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const before = await findById(id);
  assertCanChange(user, "blog", before.createdById);
  const post = await checkForSave({ ...(body.data.post as object), slug: before.slug }, { draft: before.status !== "published" });
  const content: Partial<BlogPost> = { ...post };
  delete content.slug;
  const saved = content as Content;
  const version = new Date(body.data.version);
  if (Number.isNaN(version.getTime())) throw ApiError.validation({ version: "Bad version. Reload the page and try again." });

  let row;
  try {
    row = await getDb().blogPost.update({
      where: { id: before.id, updatedAt: version },
      data: { content: asJson(saved), ...columns(saved), updatedById: user.id, updatedByName: user.name },
    });
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) {
      throw ApiError.conflict("Someone else saved this post after you opened it. Reload the page to see their changes, then make yours again.");
    }
    throw error;
  }
  const changes = contentChanges(before.content as Record<string, unknown>, saved);
  if (changes.length) await recordAudit(user, { action: "blog_post.update", target: { type: "blog_post", id, label: saved.title }, changes });
  if (before.status === "published") refreshWebsite();
  return toAdmin(row);
}

/** Publishes or unpublishes. */
export async function setPostStatus(user: SessionUser, id: string, raw: unknown): Promise<AdminBlogPost> {
  if (!hasPermission(user, "blog:edit_own")) throw ApiError.forbidden();
  const body = postStatusSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const { status } = body.data;
  const before = await findById(id);
  assertCanChange(user, "blog", before.createdById);
  if (before.status === status) return toAdmin(before);
  // Never publish something the website would refuse to show.
  if (status === "published") {
    await checkForSave({ ...(before.content as object), slug: before.slug }, { message: "This post isn't ready to publish. Fill in the fields below first." });
    await assertNotRedirected(blogPath(before.slug));
  }

  const row = await ifUnchanged("post", getDb().blogPost.update({ where: { id: before.id, updatedAt: before.updatedAt }, data: { status, updatedById: user.id, updatedByName: user.name } }));
  await recordAudit(user, { action: "blog_post.update", target: { type: "blog_post", id, label: titleOf(before) }, changes: [{ field: "status", before: before.status, after: status }] });
  refreshWebsite();
  return toAdmin(row);
}

/** Deletes a draft for good. A published post has to be unpublished first. */
export async function deletePost(user: SessionUser, id: string): Promise<void> {
  if (!hasPermission(user, "blog:edit_own")) throw ApiError.forbidden();
  const before = await findById(id);
  assertCanChange(user, "blog", before.createdById);
  const { count } = await getDb().blogPost.deleteMany({ where: { id: before.id, status: "draft" } });
  if (!count) throw ApiError.conflict("Unpublish this post before deleting it.");
  await recordAudit(user, { action: "blog_post.delete", target: { type: "blog_post", id, label: titleOf(before) } });
  refreshWebsite();
}

/** Drops the website's cached blog (and the pages' list of unpublished links). */
function refreshWebsite(): void {
  revalidateTag(BLOG_TAG, { expire: 0 });
}

/** The post's own data (zod; `draft`: it may have empty boxes), then that every tour on it exists. Throws 422 with field errors. */
async function checkForSave(raw: unknown, { message, draft = false }: { message?: string; draft?: boolean } = {}): Promise<BlogPost> {
  const checked = draft ? checkPostDraft(raw) : checkPost(raw);
  if (!checked.ok) throw ApiError.validation(checked.fields, message);
  const { post } = checked;
  if (post.category && !(await getBlogCategories()).some((c) => c.id === post.category)) {
    throw ApiError.validation({ category: "This category is no longer on Admin → Blog categories. Choose another." }, message ?? "The post's category doesn't exist.");
  }
  if (post.destinations.length) {
    const known = new Set((await getDb().destination.findMany({ where: { slug: { in: post.destinations } }, select: { slug: true } })).map((d) => d.slug));
    const unknown = post.destinations.find((d) => !known.has(d));
    if (unknown) throw ApiError.validation({ destinations: `No destination "${unknown}". Untick it and choose again.` }, message ?? "A destination on this post doesn't exist.");
  }
  // A main destination that is no longer ticked is not kept.
  if (post.mainDestination && !post.destinations.includes(post.mainDestination)) delete post.mainDestination;
  const slugs = [...new Set([...post.tours, ...tourCardSlugs(post.body.content)])];
  if (slugs.length) {
    const found = new Set((await getDb().tour.findMany({ where: { slug: { in: slugs } }, select: { slug: true } })).map((t) => t.slug));
    const missing = slugs.filter((s) => !found.has(s));
    if (missing.length) {
      const field = post.tours.some((s) => missing.includes(s)) ? "tours" : "body";
      throw ApiError.validation({ [field]: `No tour with the address "${missing[0]}". Remove it and choose again.` }, message ?? "A tour on this post doesn't exist.");
    }
  }
  return post;
}

async function findById(id: string): Promise<StoredPost> {
  if (!isUuid(id)) throw ApiError.notFound("No blog post with this id.");
  const row = await getDb().blogPost.findUnique({ where: { id } });
  if (!row) throw ApiError.notFound("No blog post with this id.");
  return row;
}

const titleOf = (p: StoredPost) => String((p.content as { title?: unknown } | null)?.title ?? p.slug);

function toRow(p: StoredPost): AdminBlogRow {
  const c = (p.content ?? {}) as Partial<BlogPost>;
  return {
    id: p.id,
    slug: p.slug,
    title: titleOf(p),
    status: statusOf(p.status),
    author: c.author ?? "",
    publishedOn: c.publishedOn ?? "",
    updatedAt: p.updatedAt.toISOString(),
    updatedBy: p.updatedByName,
  };
}

function toAdmin(p: StoredPost): AdminBlogPost {
  const raw = { ...(p.content as object), slug: p.slug };
  const checked = checkPostDraft(raw);
  return {
    id: p.id,
    slug: p.slug,
    status: statusOf(p.status),
    // The editor gets the data even if it fails the check (hand-edited), so it can be fixed.
    post: checked.ok ? checked.post : (raw as BlogPost),
    version: p.updatedAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    updatedBy: p.updatedByName,
    createdById: p.createdById,
  };
}
