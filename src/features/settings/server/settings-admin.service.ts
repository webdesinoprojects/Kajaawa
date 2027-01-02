import "server-only";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { cabPath } from "@/content/cabs/slugs";
import { servedPaths } from "@/content/served-paths";
import { defaultLabels, labelsSchema, type LabelsSettings } from "@/content/labels/schema";
import { defaultThemeLists, themeListsSchema, type Theme, type ThemeLists } from "@/content/themes/schema";
import { blogCategoriesSchema, defaultBlogCategories, type BlogCategoriesSettings } from "@/content/blog/categories";
import { defaultAttractionsIndex, defaultThingsIndex } from "@/content/settings/defaults";
import { destinationIndexSchema, homeSchema, SETTING_KEYS, siteSchema, toursIndexSchema, type DestinationIndexSettings, type HomeSettings, type SiteSettings, type ToursIndexSettings } from "@/content/settings/schema";
import { linkablePages as searchablePages } from "@/features/links/server/linkable-pages";
import { recordAudit } from "@/features/audit/server/audit.service";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import type { Prisma } from "@/generated/prisma/client";
import { hasPermission } from "@/server/auth/permissions";
import { contentChanges } from "@/server/content/content-changes";
import { getDb } from "@/server/db/prisma";
import { isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import { ApiError } from "@/server/utils/api-error";
import type { AdminSetting, HomeOptions, HomeRowTick, LinkablePage } from "../settings-admin.types";
import { BLOG_CATEGORIES_TAG, HOME_TAG, LABELS_TAG, SITE_TAG, THEMES_TAG } from "./settings.service";

/**
 * Admin → Home page (with its /tours/, /attractions/ and /things-to-do/ pages) and Admin → Site settings. The home page
 * screens need home:view to read and home:edit to change (decision 10.41); the site
 * settings are for admins only (10.37). Each is one `content_settings` row, saved whole,
 * refused if someone saved in between (409).
 */

const saveSchema = z.object({ content: z.unknown(), version: z.string().min(1, "Missing version. Reload the page and try again.") });

type Access = "view" | "edit";

function requireHome(user: SessionUser, access: Access): void {
  if (!hasPermission(user, `home:${access}`)) throw ApiError.forbidden();
}
function requireAdmin(user: SessionUser): void {
  if (!user.active || user.role !== "admin") throw ApiError.forbidden();
}

export async function getHomeAdmin(user: SessionUser): Promise<AdminSetting<HomeSettings>> {
  requireHome(user, "view");
  return read(SETTING_KEYS.home, homeSchema);
}

export async function saveHome(user: SessionUser, raw: unknown): Promise<AdminSetting<HomeSettings>> {
  requireHome(user, "edit");
  return save(user, raw, { key: SETTING_KEYS.home, schema: homeSchema, label: "the home page", tag: HOME_TAG, check: checkHomeLinks });
}

export async function getToursPageAdmin(user: SessionUser): Promise<AdminSetting<ToursIndexSettings>> {
  requireHome(user, "view");
  return read(SETTING_KEYS.toursIndex, toursIndexSchema);
}

export async function saveToursPage(user: SessionUser, raw: unknown): Promise<AdminSetting<ToursIndexSettings>> {
  requireHome(user, "edit");
  return save(user, raw, { key: SETTING_KEYS.toursIndex, schema: toursIndexSchema, label: "the /tours/ page", tag: HOME_TAG });
}

/** The record is made with the starting texts the first time it is opened (1 Jan 2027). */
async function getDestinationIndex(user: SessionUser, key: string, starting: DestinationIndexSettings): Promise<AdminSetting<DestinationIndexSettings>> {
  requireHome(user, "view");
  await getDb().contentSetting.upsert({ where: { key }, create: { key, content: starting as unknown as Prisma.InputJsonValue }, update: {} });
  return read(key, destinationIndexSchema);
}

export const getAttractionsPageAdmin = (user: SessionUser) => getDestinationIndex(user, SETTING_KEYS.attractionsIndex, defaultAttractionsIndex);
export const getThingsPageAdmin = (user: SessionUser) => getDestinationIndex(user, SETTING_KEYS.thingsIndex, defaultThingsIndex);

export async function saveAttractionsPage(user: SessionUser, raw: unknown): Promise<AdminSetting<DestinationIndexSettings>> {
  requireHome(user, "edit");
  return save(user, raw, { key: SETTING_KEYS.attractionsIndex, schema: destinationIndexSchema, label: "the /attractions/ page", tag: HOME_TAG });
}

export async function saveThingsPage(user: SessionUser, raw: unknown): Promise<AdminSetting<DestinationIndexSettings>> {
  requireHome(user, "edit");
  return save(user, raw, { key: SETTING_KEYS.thingsIndex, schema: destinationIndexSchema, label: "the /things-to-do/ page", tag: HOME_TAG });
}

export async function getSiteAdmin(user: SessionUser): Promise<AdminSetting<SiteSettings>> {
  requireAdmin(user);
  return read(SETTING_KEYS.site, siteSchema);
}

export async function saveSite(user: SessionUser, raw: unknown): Promise<AdminSetting<SiteSettings>> {
  requireAdmin(user);
  return save(user, raw, { key: SETTING_KEYS.site, schema: siteSchema, label: "the site settings", tag: SITE_TAG });
}

/** Admin → Labels (admins only). The record is made with the starting list the first time it is opened. */
export async function getLabelsAdmin(user: SessionUser): Promise<AdminSetting<LabelsSettings>> {
  requireAdmin(user);
  await getDb().contentSetting.upsert({
    where: { key: SETTING_KEYS.labels },
    create: { key: SETTING_KEYS.labels, content: defaultLabels as unknown as Prisma.InputJsonValue },
    update: {},
  });
  return read(SETTING_KEYS.labels, labelsSchema);
}

export async function saveLabels(user: SessionUser, raw: unknown): Promise<AdminSetting<LabelsSettings>> {
  requireAdmin(user);
  return save(user, raw, { key: SETTING_KEYS.labels, schema: labelsSchema, label: "the labels", tag: LABELS_TAG });
}

/**
 * Admin → Blog categories: whoever can view the blog sees them, whoever can edit blog posts
 * changes them. The record is made with the starting list the first time it is opened.
 */
export async function getBlogCategoriesAdmin(user: SessionUser): Promise<AdminSetting<BlogCategoriesSettings>> {
  if (!hasPermission(user, "blog:view")) throw ApiError.forbidden();
  await getDb().contentSetting.upsert({
    where: { key: SETTING_KEYS.blogCategories },
    create: { key: SETTING_KEYS.blogCategories, content: defaultBlogCategories as unknown as Prisma.InputJsonValue },
    update: {},
  });
  return read(SETTING_KEYS.blogCategories, blogCategoriesSchema);
}

export async function saveBlogCategories(user: SessionUser, raw: unknown): Promise<AdminSetting<BlogCategoriesSettings>> {
  if (!hasPermission(user, "blog:edit")) throw ApiError.forbidden();
  return save(user, raw, { key: SETTING_KEYS.blogCategories, schema: blogCategoriesSchema, label: "the blog categories", tag: BLOG_CATEGORIES_TAG });
}

/**
 * Admin → Themes (admins only): the three lists, tours, experiences and attractions (15 Dec
 * 2026). The record is made with the starting lists the first time it is opened.
 */
export async function getThemeListsAdmin(user: SessionUser): Promise<AdminSetting<ThemeLists>> {
  requireAdmin(user);
  await getDb().contentSetting.upsert({
    where: { key: SETTING_KEYS.themeLists },
    create: { key: SETTING_KEYS.themeLists, content: defaultThemeLists as unknown as Prisma.InputJsonValue },
    update: {},
  });
  return read(SETTING_KEYS.themeLists, themeListsSchema);
}

export async function saveThemeLists(user: SessionUser, raw: unknown): Promise<AdminSetting<ThemeLists>> {
  requireAdmin(user);
  return save(user, raw, { key: SETTING_KEYS.themeLists, schema: themeListsSchema, label: "the themes", tag: THEMES_TAG });
}

/**
 * Adds one theme to a list (15 Dec 2026) from inside an editor, not only for admins: to the
 * tour or experience list from a tour's or experience's editor (anyone who can edit tours or
 * experiences: a tour's Things to do box adds to the experience list, an experience's Tours
 * page box to the tour list), to the attraction list from a destination's attractions
 * (anyone who can edit destinations), to the trip type list from a cab page (anyone who can edit cab pages, 17 Dec 2026). A theme with the same name (any case) in that list is not added twice: that one is
 * returned. "Edit own" is enough: it adds, it never changes one. Returns the new theme and that whole list.
 */
export async function addTheme(user: SessionUser, raw: unknown): Promise<{ theme: Theme; themes: Theme[] }> {
  const body = addThemeSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const { kind } = body.data;
  const allowed =
    kind === "attractions"
      ? hasPermission(user, "destinations:edit_own")
      : kind === "cabs"
        ? hasPermission(user, "cab_pages:edit_own")
        : hasPermission(user, "tours:edit_own");
  if (!user.active || !allowed) throw ApiError.forbidden();
  const name = body.data.name.trim();
  const db = getDb();
  const row = await db.contentSetting.upsert({
    where: { key: SETTING_KEYS.themeLists },
    create: { key: SETTING_KEYS.themeLists, content: defaultThemeLists as unknown as Prisma.InputJsonValue },
    update: {},
  });
  const current = themeListsSchema.safeParse(row.content);
  if (!current.success) throw ApiError.validation({ name: "The themes have errors. Fix them on Admin → Themes first." });
  const list: Theme[] = current.data[kind];
  const same = list.find((t) => t.name.trim().toLowerCase() === name.toLowerCase());
  if (same) return { theme: same, themes: list };

  // New one at the end of its list; the schema gives it its id from the name.
  const next = themeListsSchema.safeParse({ ...current.data, [kind]: [...list, { name }] });
  if (!next.success) throw ApiError.validation({ name: next.error.issues[0]?.message ?? "This theme can't be added." });
  try {
    await db.contentSetting.update({
      where: { id: row.id, updatedAt: row.updatedAt },
      data: { content: next.data as unknown as Prisma.InputJsonValue, updatedById: user.id, updatedByName: user.name },
    });
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) throw ApiError.conflict("Someone changed the themes at the same moment. Try again.");
    throw error;
  }
  const themes: Theme[] = next.data[kind];
  const theme = themes[themes.length - 1]!;
  await recordAudit(user, {
    action: "content_setting.update",
    target: { type: "content_setting", id: row.id, label: "the themes" },
    changes: [{ field: kind, before: null, after: theme.name }],
  });
  revalidateTag(THEMES_TAG, { expire: 0 });
  return { theme, themes };
}

const addThemeSchema = z.object({
  kind: z.enum(["tours", "experiences", "attractions", "cabs"]),
  name: z.string().trim().min(1, "Type the theme's name.").max(40, "At most 40 characters."),
});

type DestinationRow = { slug: string; name: string | null; status: string; image: string | null };

/** The tours, pages and destinations the home page screen can choose from. */
export async function homeOptions(user: SessionUser): Promise<HomeOptions> {
  requireHome(user, "view");
  const db = getDb();
  const [tours, pages, rowPages, linkPages, destinations] = await Promise.all([
    db.tour.findMany({ select: { slug: true, title: true, status: true }, orderBy: [{ title: "asc" }, { slug: "asc" }] }),
    linkablePages(),
    homeRowTicks(),
    searchablePages(),
    // Only the name and first photo, not the whole content.
    db.$queryRaw<DestinationRow[]>`select slug, content->>'name' as name, status, content->'hero'->'images'->0->>'src' as image from destinations`,
  ]);
  return { tours: tours.map((t) => ({ value: t.slug, label: `${t.title || t.slug}${t.status === "draft" ? " (draft)" : ""}` })), pages, rowPages, linkPages, destinations: destinations.map((d) => ({ slug: d.slug, name: d.name || d.slug, draft: d.status !== "published", image: d.image || null })).sort((a, b) => a.name.localeCompare(b.name)) };
}

/** Every page that ticks a home row, drafts too, with its card title. Reads only these fields. */
async function homeRowTicks(): Promise<HomeRowTick[]> {
  const rows = await getDb().$queryRaw<{ id: string; path: string; title: string; card_title: string | null; card_image: string | null; status: string; rows: unknown; created_at: Date }[]>`
    select id, path, title, content->'home'->>'title' as card_title, content->'home'->>'image' as card_image, status, content->'home'->'rows' as rows, created_at
    from pages
    where jsonb_typeof(content->'home'->'rows') = 'array' and jsonb_array_length(content->'home'->'rows') > 0`;
  return rows.map((r) => ({
    id: r.id,
    path: r.path,
    title: r.card_title || r.title,
    draft: r.status !== "published",
    rows: Array.isArray(r.rows) ? r.rows.filter((x): x is string => typeof x === "string") : [],
    createdAt: r.created_at.toISOString(),
    ownTitle: r.card_title || null,
    ownImage: r.card_image || null,
  }));
}

async function linkablePages(): Promise<LinkablePage[]> {
  const db = getDb();
  // Only the hero photo of each, not the whole content (the test database's transfer is limited).
  const [pages, cabs] = await Promise.all([
    db.$queryRaw<{ path: string; title: string; status: string; hero: string | null }[]>`select path, title, status, content->'hero'->>'src' as hero from pages`,
    db.$queryRaw<{ slug: string; title: string; status: string; hero: string | null }[]>`select slug, title, status, content->>'heroImage' as hero from cab_pages`,
  ]);
  const entry = (value: string, title: string, status: string, image: unknown): LinkablePage => ({
    value,
    title,
    label: `${title} (${value})${status === "draft" ? " · draft" : ""}`,
    image: typeof image === "string" && image ? image : null,
  });
  return [
    ...pages.map((p) => entry(p.path, p.title, p.status, p.hero)),
    ...cabs.map((c) => entry(cabPath(c.slug), c.title, c.status, c.hero)),
  ].sort((a, b) => a.title.localeCompare(b.title));
}

/** Every tour and page the home page points at must exist (drafts are allowed and stay hidden). */
async function checkHomeLinks(home: HomeSettings): Promise<void> {
  const [tours, pages] = await Promise.all([getDb().tour.findMany({ select: { slug: true } }), linkablePages()]);
  const slugs = new Set(tours.map((t) => t.slug));
  const paths = new Set([...pages.map((p) => p.value), ...servedPaths]);
  const broken: Record<string, string> = {};
  const checkTours = (list: string[], at: string) =>
    list.forEach((slug, i) => {
      if (!slugs.has(slug)) broken[`${at}.${i}`] = `No tour with the address "${slug}". Remove it and choose again.`;
    });
  home.tourRows.forEach((row, i) => checkTours(row.tours, `tourRows.${i}.tours`));
  checkTours(home.dayTours.tours, "dayTours.tours");
  // The photo-card rows' picked pages may be saved even if not live: the website hides those
  // cards and the editor shows them in red (client decision, 19 Dec 2026).
  home.cabServices.links.forEach((link, i) => {
    if (!paths.has(link.href)) broken[`cabServices.links.${i}.href`] = "Choose a page that exists.";
  });
  if (Object.keys(broken).length) throw ApiError.validation(broken, "Some tours or pages don't exist.");
}

async function find(key: string) {
  const row = await getDb().contentSetting.findUnique({ where: { key } });
  if (!row) throw ApiError.notFound(`"${key}" is not in the database yet. Run npm run content:import.`);
  return row;
}

type Row = Awaited<ReturnType<typeof find>>;

const toAdmin = <T>(row: Row, content: T): AdminSetting<T> => ({
  id: row.id,
  key: row.key,
  content,
  version: row.updatedAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
  updatedBy: row.updatedByName,
});

async function read<T>(key: string, schema: z.ZodType<T>): Promise<AdminSetting<T>> {
  const row = await find(key);
  const parsed = schema.safeParse(row.content);
  // The editor gets the data even if it fails the check (hand-edited), so it can be fixed.
  return toAdmin(row, parsed.success ? parsed.data : (row.content as T));
}

async function save<T extends object>(
  user: SessionUser,
  raw: unknown,
  { key, schema, label, tag, check }: { key: string; schema: z.ZodType<T>; label: string; tag: string; check?: (content: T) => Promise<void> },
): Promise<AdminSetting<T>> {
  const body = saveSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const parsed = schema.safeParse(body.data.content);
  if (!parsed.success) throw ApiError.validation(issueFields(parsed.error));
  await check?.(parsed.data);
  const before = await find(key);
  const version = new Date(body.data.version);
  if (Number.isNaN(version.getTime())) throw ApiError.validation({ version: "Bad version. Reload the page and try again." });

  let row: Row;
  try {
    row = await getDb().contentSetting.update({
      where: { id: before.id, updatedAt: version },
      data: { content: parsed.data as unknown as Prisma.InputJsonValue, updatedById: user.id, updatedByName: user.name },
    });
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) {
      throw ApiError.conflict(`Someone else saved ${label} after you opened it. Reload the page to see their changes, then make yours again.`);
    }
    throw error;
  }

  const changes = contentChanges(before.content as Record<string, unknown>, parsed.data as Record<string, unknown>);
  if (changes.length) await recordAudit(user, { action: "content_setting.update", target: { type: "content_setting", id: row.id, label }, changes });
  revalidateTag(tag, { expire: 0 });
  return toAdmin(row, parsed.data);
}
