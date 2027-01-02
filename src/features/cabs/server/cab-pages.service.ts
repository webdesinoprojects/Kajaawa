import { checkCabShows } from "@/features/destinations/server/where-it-shows";
import { hasAddressCode } from "@/content/address-codes";
import "server-only";
import { withoutEmptyText } from "@/features/admin-shell/article-text";
import { splitLinkSections } from "@/content/links/link-sections";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import {
  CAB_SETTING_KEYS,
  cabFormSchema,
  cabIndexSchema,
  cabPageSchema,
  type CabBlock,
  type CabForm,
  type CabIndexPage,
  type CabPage,
} from "@/content/cabs/schema";
import { cabPath, CAB_SLUG_PATTERN } from "@/content/cabs/slugs";
import { recordAudit } from "@/features/audit/server/audit.service";
import type { SessionUser } from "@/features/auth/server/auth.service";
import type { Prisma } from "@/generated/prisma/client";
import { assertCanChange, hasPermission } from "@/server/auth/permissions";
import { contentChanges } from "@/server/content/content-changes";
import { ifUnchanged } from "@/server/content/if-unchanged";
import { isUuid } from "@/server/db/ids";
import { containsAny, pagedList } from "@/server/db/paged-list";
import { assertNotRedirected } from "@/server/content/redirected-address";
import { getDb } from "@/server/db/prisma";
import { isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import { ApiError } from "@/server/utils/api-error";
import type { ListQuery, Paged } from "@/server/utils/list-query";
import {
  CAB_PAGE_STATUS_LIST,
  cabPageStatusSchema,
  checkCabForm,
  checkCabIndex,
  checkCabPage,
  checkCabPageDraft,
  createCabPageSchema,
  issueFields,
  saveCabPageSchema,
  saveCabSettingSchema,
  type AdminCabPageStatus,
} from "../cab-pages-admin.schema";
import type { AdminCabForm, AdminCabIndex, AdminCabPage, AdminCabPageRow, AdminCabSetting, CabBookingBox, CabPageLinkOptions } from "../cab-pages-admin.types";
import { bookingBoxSchema } from "@/features/cab-booking/cab-fares-admin.schema";
import { boxOfContent } from "@/features/cab-booking/trip-type-box";
import { refreshFares } from "@/features/cab-booking/server/cab-fares-admin.shared";
import { pagePrefillSchema } from "@/content/cab-booking/schema";
import { Prisma as PrismaNS } from "@/generated/prisma/client";

/**
 * Cab pages: what the website reads. Stored in PostgreSQL:
 * - `cab_pages`: one row per /cars/<slug>/ page; the page minus its slug is one JSON
 *   column (`content`), checked by zod (`cabPageSchema`) on every read.
 * - `content_settings` key "cabs.index": the /cars/ page (`cabIndexSchema`).
 * - `content_settings` key "cabs.form": the cab booking form's options (`cabFormSchema`),
 *   which the cab enquiry check accepts.
 *
 * Website reads are cached ("use cache") and tagged `cab-pages` (pages) or `cab-form`
 * (the form). Admin saves of what the website shows expire those tags, so a change
 * shows on the next visit with no rebuild (the proxy's 404 list within ~15 seconds). The cache also refreshes itself every hour, which picks
 * up changes made outside the admin (the import script).
 */

/** Cache tag on every website read of cab pages and the /cars/ page. */
export const CAB_PAGES_TAG = "cab-pages";
/** Cache tag on reads of the cab booking form's options. */
export const CAB_FORM_TAG = "cab-form";

// ─── Website ─────────────────────────────────────────────────────────────────

/** One published cab page, or null (unknown slug, draft, or data that fails the check). */
export async function getCabPage(slug: string): Promise<CabPage | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(CAB_PAGES_TAG);
  if (slug.length > 120 || !CAB_SLUG_PATTERN.test(slug)) return null;
  const row = await getDb().cabPage.findUnique({ where: { slug, status: "published" }, select: { content: true } });
  return row ? parsePage(slug, row.content) : null;
}

/** Slugs of every published cab page, A–Z. */
export async function listLiveCabSlugs(): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CAB_PAGES_TAG);
  const rows = await getDb().cabPage.findMany({ where: { status: "published" }, select: { slug: true }, orderBy: { slug: "asc" } });
  return rows.map((r) => r.slug);
}

/** The /cars/ page, or null if it is missing or fails the check (logged). */
export async function getCabIndexPage(): Promise<CabIndexPage | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(CAB_PAGES_TAG);
  const row = await getDb().contentSetting.findUnique({ where: { key: CAB_SETTING_KEYS.index }, select: { content: true } });
  if (!row) {
    console.error(`[cab-pages] The /cars/ page ("${CAB_SETTING_KEYS.index}") is not in the database. Run npm run content:import.`);
    return null;
  }
  const parsed = cabIndexSchema.safeParse(row.content);
  if (parsed.success) return parsed.data;
  console.error(`[cab-pages] The /cars/ page fails the check and is hidden:`, issuePaths(parsed.error.issues));
  return null;
}

/**
 * The cab booking form's options. Throws if they are missing or fail the check (logged):
 * without them no cab enquiry can be checked, so the caller answers "can't save".
 */
export async function getCabForm(): Promise<CabForm> {
  "use cache";
  cacheLife("hours");
  cacheTag(CAB_FORM_TAG);
  const row = await getDb().contentSetting.findUnique({ where: { key: CAB_SETTING_KEYS.form }, select: { content: true } });
  if (!row) throw new Error(`The cab form ("${CAB_SETTING_KEYS.form}") is not in the database. Run npm run content:import.`);
  const parsed = cabFormSchema.safeParse(row.content);
  if (!parsed.success) throw new Error(`The cab form fails its check: ${JSON.stringify(issuePaths(parsed.error.issues))}`);
  return parsed.data;
}

/** The stored content checked against the schema; null (and logged) if it fails. */
function parsePage(slug: string, content: unknown): CabPage | null {
  const parsed = cabPageSchema.safeParse({ ...(content as object), slug });
  if (parsed.success) return parsed.data;
  // Saved data is checked on every save, so this means someone edited the database by hand.
  console.error(`[cab-pages] "${slug}" fails the cab page check and is hidden:`, issuePaths(parsed.error.issues));
  return null;
}

function issuePaths(issues: { path: PropertyKey[]; message: string }[]): Record<string, string> {
  return Object.fromEntries(issues.slice(0, 10).map((i) => [i.path.join("."), i.message]));
}

/** After any change the website shows: its cached cab pages (and the /cars/ page) are dropped at once. */
function refreshPages(): void {
  revalidateTag(CAB_PAGES_TAG, { expire: 0 });
}

// ─── Admin ───────────────────────────────────────────────────────────────────
// Each function checks the user's permission itself: cab_pages:view to read,
// cab_pages:edit to change (publishing is part of edit). Errors are ApiError (403,
// 404, 409, 422 with field errors); the API routes turn them into replies.

type StoredCabPage = {
  id: string;
  slug: string;
  status: string;
  content: unknown;
  /** How the page's Cabs search form opens (`pagePrefillSchema`); null = as on /cars/. */
  bookingPrefill: unknown;
  createdById: string | null;
  updatedByName: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type PageContent = Omit<CabPage, "slug">;

/** Plain JSON (checked by zod) as Prisma's JSON input type. */
const asJson = (content: object) => content as unknown as Prisma.InputJsonValue;

const statusOf = (s: string): AdminCabPageStatus =>
  (CAB_PAGE_STATUS_LIST as readonly string[]).includes(s) ? (s as AdminCabPageStatus) : "draft";

/** One page of cab pages for the admin list, A–Z by title, with a count per status. Search: address or title. */
export async function listCabPagesAdmin(user: SessionUser, query: ListQuery<AdminCabPageStatus>): Promise<Paged<AdminCabPageRow>> {
  if (!hasPermission(user, "cab_pages:view")) throw ApiError.forbidden();
  const db = getDb();
  const where = {
    ...(query.status !== "all" ? { status: query.status } : {}),
    ...containsAny(query.q, ["slug", "title"]),
  };
  // Declared on its own: Prisma's groupBy types can't be inferred from pagedList's parameter.
  const countByStatus = () => db.cabPage.groupBy({ by: ["status"], _count: { _all: true } });
  return pagedList({
    query,
    statuses: CAB_PAGE_STATUS_LIST,
    page: ({ skip, take }) =>
      Promise.all([db.cabPage.findMany({ where, orderBy: [{ title: "asc" }, { id: "asc" }], skip, take }), db.cabPage.count({ where })]),
    countByStatus,
    toItem: toRow,
  });
}

/** How many cab pages are published and how many are drafts, for the dashboard. */
export async function cabPageCounts(user: SessionUser): Promise<{ published: number; draft: number }> {
  if (!hasPermission(user, "cab_pages:view")) throw ApiError.forbidden();
  const db = getDb();
  const [published, draft] = await Promise.all([db.cabPage.count({ where: { status: "published" } }), db.cabPage.count({ where: { status: "draft" } })]);
  return { published, draft };
}

/**
 * What the editor's pickers offer: every tour (drafts too, marked) for the tour rails.
 * Needs cab_pages:view only, so editing cab pages doesn't need tour access.
 */
export async function cabPageLinkOptions(user: SessionUser): Promise<CabPageLinkOptions> {
  if (!hasPermission(user, "cab_pages:view")) throw ApiError.forbidden();
  const [rows, index] = await Promise.all([
    getDb().tour.findMany({ select: { slug: true, title: true, status: true }, orderBy: [{ title: "asc" }, { slug: "asc" }] }),
    getDb().contentSetting.findUnique({ where: { key: CAB_SETTING_KEYS.index }, select: { content: true } }),
  ]);
  const parsed = cabIndexSchema.safeParse(index?.content);
  return {
    tours: rows.map((r) => ({ value: r.slug, label: `${r.title || r.slug}${r.status === "draft" ? " (draft)" : ""}` })),
    locations: parsed.success ? parsed.data.cabLocations.map((l) => ({ value: l.id, label: l.name })) : [],
  };
}

/** One cab page for the edit screen (drafts too), or 404. */
export async function getCabPageAdmin(user: SessionUser, id: string): Promise<AdminCabPage> {
  if (!hasPermission(user, "cab_pages:view")) throw ApiError.forbidden();
  return toAdmin(await findById(id));
}

/** Adds a new cab page as a draft. Its slug (address) can't be changed later. */
export async function createCabPage(user: SessionUser, raw: unknown): Promise<AdminCabPage> {
  if (!hasPermission(user, "cab_pages:edit_own")) throw ApiError.forbidden();
  const body = createCabPageSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const page = await checkPageForSave(body.data.page, { draft: true });
  const box = readBookingBox(body.data.page);
  const { slug, ...content } = page;
  const db = getDb();

  // /cars/<…-tp101>/ belongs to the new taxi packages (21 Dec 2026): a cab page can't end like one.
  if (hasAddressCode(slug, "taxiPackage")) throw ApiError.validation({ slug: "Addresses ending in -tp and a number are kept for taxi packages. Choose another." });

  // A redirect from this address would win over the page (the proxy redirects first).
  const redirect = await db.redirect.findUnique({ where: { fromPath: cabPath(slug) }, select: { toPath: true } });
  if (redirect) {
    throw ApiError.validation({ slug: `${cabPath(slug)} is redirected to ${redirect.toPath}. Remove that redirect first, or choose another address.` });
  }

  let row;
  try {
    row = await db.cabPage.create({
      data: {
        slug,
        status: "draft",
        content: asJson(content),
        title: content.title,
        ...(box ? { bookingPrefill: box } : {}),
        createdById: user.id,
        updatedById: user.id,
        updatedByName: user.name,
      },
    });
  } catch (error) {
    // slug is the only unique column a new cab page can clash on.
    if (isPrismaError(error, PRISMA_ERRORS.uniqueViolation)) throw ApiError.validation({ slug: "A cab page with this address already exists." });
    throw error;
  }

  await recordAudit(user, {
    action: "cab_page.create",
    target: { type: "cab_page", id: row.id, label: content.title },
    changes: [{ field: "status", before: null, after: "draft" }],
  });
  // A draft isn't on the website, but how its form opens is in the fare catalogue already.
  refreshFares();
  return toAdmin(row);
}

/**
 * Saves the whole cab page. `version` must match the saved record, so two people
 * editing at once can't silently overwrite each other (409 instead).
 */
export async function saveCabPage(user: SessionUser, id: string, raw: unknown): Promise<AdminCabPage> {
  if (!hasPermission(user, "cab_pages:edit_own")) throw ApiError.forbidden();
  const body = saveCabPageSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const before = await findById(id);
  assertCanChange(user, "cab_pages", before.createdById);
  // The address is fixed: whatever slug the body carries, the saved slug is kept.
  const content = withoutSlug(await checkPageForSave({ ...(body.data.page as object), slug: before.slug }, { draft: before.status !== "published" }));
  // undefined: the body didn't send a booking box, so the saved one is kept.
  const box = readBookingBox(body.data.page);
  const boxBefore = boxOf(before);
  const boxChanged = box !== undefined && JSON.stringify(box) !== JSON.stringify(boxBefore);
  const version = parseVersion(body.data.version);

  // Saved only if nobody saved since this version was read. No match → Prisma P2025.
  let row;
  try {
    row = await getDb().cabPage.update({
      where: { id: before.id, updatedAt: version },
      data: {
        content: asJson(content),
        title: content.title,
        ...(boxChanged ? { bookingPrefill: box ?? PrismaNS.DbNull } : {}),
        updatedById: user.id,
        updatedByName: user.name,
      },
    });
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) throw savedByOthers("cab page");
    throw error;
  }

  const changes = [
    ...contentChanges(before.content as Record<string, unknown>, content),
    ...(boxChanged ? contentChanges({ bookingBox: boxBefore } as Record<string, unknown>, { bookingBox: box } as Record<string, unknown>) : []),
  ];
  if (changes.length) await recordAudit(user, { action: "cab_page.update", target: { type: "cab_page", id, label: content.title }, changes });
  if (before.status === "published") refreshPages();
  // How the form opens is part of the fare catalogue (its page settings), so that cache goes too.
  if (boxChanged || changes.some((c) => c.field.startsWith("cabTypes"))) refreshFares();
  return toAdmin(row);
}

/** Publishes or unpublishes (draft = hidden: its page answers 404 and destination cards leave it out). */
export async function setCabPageStatus(user: SessionUser, id: string, raw: unknown): Promise<AdminCabPage> {
  if (!hasPermission(user, "cab_pages:edit_own")) throw ApiError.forbidden();
  const body = cabPageStatusSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const { status } = body.data;

  const before = await findById(id);
  assertCanChange(user, "cab_pages", before.createdById);
  if (before.status === status) return toAdmin(before);
  if (status === "published") {
    // Never publish something the website would refuse to show, or that shows missing tours.
    await checkPageForSave({ ...(before.content as object), slug: before.slug }, { message: "This cab page isn't ready to publish. Fill in the fields below first." });
    await assertNotRedirected(cabPath(before.slug));
  }

  const row = await ifUnchanged("cab page", getDb().cabPage.update({ where: { id: before.id, updatedAt: before.updatedAt }, data: { status, updatedById: user.id, updatedByName: user.name } }));

  await recordAudit(user, {
    action: "cab_page.update",
    target: { type: "cab_page", id, label: titleOf(before) },
    changes: [{ field: "status", before: before.status, after: status }],
  });
  refreshPages();
  return toAdmin(row);
}

// ─── Admin: the /cars/ page and the cab form (single records) ───────────────

/** The /cars/ page for its edit screen. */
export async function getCabIndexAdmin(user: SessionUser): Promise<AdminCabIndex> {
  if (!hasPermission(user, "cab_pages:view")) throw ApiError.forbidden();
  const row = await findSetting(CAB_SETTING_KEYS.index);
  const setting = toSetting(row, cabIndexSchema.safeParse(row.content));
  return { ...setting, content: withLinkSections(setting.content) };
}

/** Saves the /cars/ page. 409 if someone saved in between. */
export async function saveCabIndex(user: SessionUser, raw: unknown): Promise<AdminCabIndex> {
  return saveSetting(user, raw, {
    key: CAB_SETTING_KEYS.index,
    label: "the /cars/ page",
    check: async (content) => {
      const checked = checkCabIndex(content);
      if (!checked.ok) throw ApiError.validation(checked.fields);
      await checkTourRails(checked.value.blocks);
      return { ...checked.value, blocks: withoutEmptyText(checked.value.blocks) };
    },
    refresh: refreshPages,
  });
}

/** The cab booking form's options for their edit screen. */
export async function getCabFormAdmin(user: SessionUser): Promise<AdminCabForm> {
  if (!hasPermission(user, "cab_pages:view")) throw ApiError.forbidden();
  const row = await findSetting(CAB_SETTING_KEYS.form);
  return toSetting(row, cabFormSchema.safeParse(row.content));
}

/**
 * Saves the cab booking form's options. From the next request on, the cab enquiry
 * check accepts only the new options. Enquiries already saved keep their values.
 */
export async function saveCabForm(user: SessionUser, raw: unknown): Promise<AdminCabForm> {
  return saveSetting(user, raw, {
    key: CAB_SETTING_KEYS.form,
    label: "the cab booking form",
    check: async (content) => {
      const checked = checkCabForm(content);
      if (!checked.ok) throw ApiError.validation(checked.fields);
      return checked.value;
    },
    refresh: () => revalidateTag(CAB_FORM_TAG, { expire: 0 }),
  });
}

type StoredSetting = { id: string; key: string; content: unknown; updatedByName: string | null; updatedAt: Date };

async function saveSetting<T extends object>(
  user: SessionUser,
  raw: unknown,
  { key, label, check, refresh }: { key: string; label: string; check: (content: unknown) => Promise<T>; refresh: () => void },
): Promise<AdminCabSetting<T>> {
  if (!hasPermission(user, "cab_pages:edit")) throw ApiError.forbidden();
  const body = saveCabSettingSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const before = await findSetting(key);
  const content = await check(body.data.content);
  const version = parseVersion(body.data.version);

  let row;
  try {
    row = await getDb().contentSetting.update({
      where: { id: before.id, updatedAt: version },
      data: { content: asJson(content), updatedById: user.id, updatedByName: user.name },
    });
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) throw savedByOthers(label.replace(/^the /, ""));
    throw error;
  }

  const changes = contentChanges(before.content as Record<string, unknown>, content as Record<string, unknown>);
  if (changes.length) await recordAudit(user, { action: "content_setting.update", target: { type: "content_setting", id: row.id, label }, changes });
  refresh();
  return { id: row.id, key: row.key, content, version: row.updatedAt.toISOString(), updatedAt: row.updatedAt.toISOString(), updatedBy: row.updatedByName };
}

async function findSetting(key: string): Promise<StoredSetting> {
  const row = await getDb().contentSetting.findUnique({ where: { key } });
  if (!row) throw ApiError.notFound(`"${key}" is not in the database yet. Run npm run content:import.`);
  return row;
}

function toSetting<T>(row: StoredSetting, parsed: { success: true; data: T } | { success: false }): AdminCabSetting<T> {
  // The editor gets the data even if it fails the check (e.g. hand-edited), so it can be fixed.
  return {
    id: row.id,
    key: row.key,
    content: parsed.success ? parsed.data : (row.content as T),
    version: row.updatedAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    updatedBy: row.updatedByName,
  };
}

/** For the editor: a page saved before the Links section existed gets its last headings with links there (29 Dec 2026). */
function withLinkSections<P extends Pick<CabPage, "blocks" | "linkSections">>(page: P): P {
  if (page.linkSections || !Array.isArray(page.blocks)) return page;
  const { blocks, sections } = splitLinkSections(page.blocks);
  return { ...page, blocks, linkSections: sections };
}

// ─── Admin helpers ───────────────────────────────────────────────────────────

/**
 * The checks every save and publish of a cab page runs: the page's own data (zod),
 * then that every tour in its rails exists. `draft`: it may have empty boxes. Throws 422 with field errors.
 */
async function checkPageForSave(raw: unknown, { message, draft = false }: { message?: string; draft?: boolean } = {}): Promise<CabPage> {
  const checked = draft ? checkCabPageDraft(raw) : checkCabPage(raw);
  if (!checked.ok) throw ApiError.validation(checked.fields, message);
  await checkTourRails(checked.value.blocks, message);
  // Text boxes left empty in the form are not kept.
  checked.value.blocks = withoutEmptyText(checked.value.blocks);
  // Ticks of deleted destinations and trip types come off quietly (17 Dec 2026), and of
  // removed cab locations (19 Dec 2026).
  const [page, known] = await Promise.all([checkCabShows(checked.value), cabLocationIds()]);
  return { ...page, locations: [...new Set(page.locations)].filter((id) => known.has(id)) };
}

/** The ids of the /cars/ page's cab locations, as saved (19 Dec 2026). */
async function cabLocationIds(): Promise<Set<string>> {
  const row = await getDb().contentSetting.findUnique({ where: { key: CAB_SETTING_KEYS.index }, select: { content: true } });
  const parsed = cabIndexSchema.safeParse(row?.content);
  return new Set(parsed.success ? parsed.data.cabLocations.map((l) => l.id) : []);
}

/** Every tour in a rail must exist (drafts allowed: the website skips unpublished ones). */
async function checkTourRails(blocks: CabBlock[], message?: string): Promise<void> {
  const slugs = [...new Set(blocks.flatMap((b) => (b.type === "tours" ? b.slugs : [])))];
  if (!slugs.length) return;
  const found = new Set((await getDb().tour.findMany({ where: { slug: { in: slugs } }, select: { slug: true } })).map((t) => t.slug));
  const broken: Record<string, string> = {};
  blocks.forEach((b, i) => {
    if (b.type !== "tours") return;
    b.slugs.forEach((slug, j) => {
      if (!found.has(slug)) broken[`blocks.${i}.slugs.${j}`] = `No tour with the address "${slug}".`;
    });
  });
  if (Object.keys(broken).length) throw ApiError.validation(broken, message ?? "Some tours in the rails don't exist.");
}

function parseVersion(value: string): Date {
  const version = new Date(value);
  if (Number.isNaN(version.getTime())) throw ApiError.validation({ version: "Bad version. Reload the page and try again." });
  return version;
}

const savedByOthers = (what: string) =>
  ApiError.conflict(`Someone else saved this ${what} after you opened it. Reload the page to see their changes, then make yours again.`);

async function findById(id: string): Promise<StoredCabPage> {
  if (!isUuid(id)) throw ApiError.notFound("No cab page with this id.");
  const row = await getDb().cabPage.findUnique({ where: { id } });
  if (!row) throw ApiError.notFound("No cab page with this id.");
  return row;
}

const titleOf = (p: StoredCabPage) => String((p.content as { title?: unknown } | null)?.title ?? p.slug);

function toRow(p: StoredCabPage): AdminCabPageRow {
  return {
    id: p.id,
    slug: p.slug,
    title: titleOf(p),
    status: statusOf(p.status),
    updatedAt: p.updatedAt.toISOString(),
    updatedBy: p.updatedByName,
  };
}

/** How the page's search form opens: as saved, else as its trip types say (trip-type-box.ts). */
function boxOf(p: StoredCabPage): CabBookingBox {
  const parsed = pagePrefillSchema.safeParse(p.bookingPrefill);
  return parsed.success ? (parsed.data as CabBookingBox) : boxOfContent(p.content, p.slug);
}

/**
 * The booking box the form sent with the page: undefined when it sent none (keep the
 * saved one), null for "as its trip types say". Empty boxes are dropped. Errors are reported on
 * the form's booking box fields.
 */
function readBookingBox(page: unknown): CabBookingBox | null | undefined {
  if (!page || typeof page !== "object" || !("bookingBox" in page)) return undefined;
  const raw = (page as { bookingBox: unknown }).bookingBox;
  const clean = raw && typeof raw === "object" ? Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v !== "string" || v.trim() !== "")) : raw;
  const parsed = bookingBoxSchema.safeParse(clean ?? null);
  if (!parsed.success) {
    throw ApiError.validation(Object.fromEntries(Object.entries(issueFields(parsed.error)).map(([k, v]) => [`bookingBox.${k}`, v])));
  }
  return (parsed.data as CabBookingBox | null) ?? null;
}

function toAdmin(p: StoredCabPage): AdminCabPage {
  // The editor gets the data even if it fails the check (e.g. hand-edited), so it can be fixed.
  const raw = { ...(p.content as object), slug: p.slug };
  const checked = checkCabPageDraft(raw);
  return {
    id: p.id,
    slug: p.slug,
    status: statusOf(p.status),
    page: { ...withLinkSections(checked.ok ? checked.value : (raw as CabPage)), bookingBox: boxOf(p) },
    // The "someone else saved first" check sends this back with the next save.
    version: p.updatedAt.toISOString(),
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    updatedBy: p.updatedByName,
    createdById: p.createdById,
  };
}

/** What is stored in `content`: the page without its slug (kept beside it). */
function withoutSlug(page: CabPage): PageContent {
  const content: Partial<CabPage> = { ...page };
  delete content.slug;
  return content as PageContent;
}
