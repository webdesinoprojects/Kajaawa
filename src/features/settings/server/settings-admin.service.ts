import "server-only";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { cabPath } from "@/content/cabs/slugs";
import { servedPaths } from "@/content/served-paths";
import { defaultLabels, labelsSchema, type LabelsSettings } from "@/content/labels/schema";
import { defaultThemes, themesSchema, type Theme, type ThemesSettings } from "@/content/themes/schema";
import { homeSchema, SETTING_KEYS, siteSchema, toursIndexSchema, type HomeSettings, type SiteSettings, type ToursIndexSettings } from "@/content/settings/schema";
import { recordAudit } from "@/features/audit/server/audit.service";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import type { Prisma } from "@/generated/prisma/client";
import { hasPermission } from "@/server/auth/permissions";
import { contentChanges } from "@/server/content/content-changes";
import { getDb } from "@/server/db/prisma";
import { isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import { ApiError } from "@/server/utils/api-error";
import type { AdminSetting, HomeOptions, LinkablePage } from "../settings-admin.types";
import { HOME_TAG, LABELS_TAG, SITE_TAG, THEMES_TAG } from "./settings.service";

/**
 * Admin → Home page (and its /tours/ page) and Admin → Site settings. The home page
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

/** Admin → Themes (admins only). The record is made with the starting list the first time it is opened. */
export async function getThemesAdmin(user: SessionUser): Promise<AdminSetting<ThemesSettings>> {
  requireAdmin(user);
  await getDb().contentSetting.upsert({
    where: { key: SETTING_KEYS.themes },
    create: { key: SETTING_KEYS.themes, content: defaultThemes as unknown as Prisma.InputJsonValue },
    update: {},
  });
  return read(SETTING_KEYS.themes, themesSchema);
}

export async function saveThemes(user: SessionUser, raw: unknown): Promise<AdminSetting<ThemesSettings>> {
  requireAdmin(user);
  return save(user, raw, { key: SETTING_KEYS.themes, schema: themesSchema, label: "the themes", tag: THEMES_TAG });
}

/**
 * Adds one theme from inside a tour's or experience's editor (anyone who can edit tours
 * or experiences, not only admins). A theme with the same name (any case) is not added
 * twice: that one is returned. Returns the new theme and the whole list.
 */
export async function addTheme(user: SessionUser, raw: unknown): Promise<{ theme: Theme; themes: Theme[] }> {
  if (!user.active || !(hasPermission(user, "tours:edit") || hasPermission(user, "experiences:edit"))) throw ApiError.forbidden();
  const body = addThemeSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const name = body.data.name.trim();
  const db = getDb();
  const row = await db.contentSetting.upsert({
    where: { key: SETTING_KEYS.themes },
    create: { key: SETTING_KEYS.themes, content: defaultThemes as unknown as Prisma.InputJsonValue },
    update: {},
  });
  const current = themesSchema.safeParse(row.content);
  if (!current.success) throw ApiError.validation({ name: "The themes list has errors. Fix it on Admin → Themes first." });
  const same = current.data.themes.find((t) => t.name.trim().toLowerCase() === name.toLowerCase());
  if (same) return { theme: same, themes: current.data.themes };

  // New one at the end; the schema gives it its id from the name.
  const next = themesSchema.safeParse({ themes: [...current.data.themes, { name }] });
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
  const theme = next.data.themes[next.data.themes.length - 1];
  await recordAudit(user, {
    action: "content_setting.update",
    target: { type: "content_setting", id: row.id, label: "the themes" },
    changes: [{ field: "themes", before: null, after: theme.name }],
  });
  revalidateTag(THEMES_TAG, { expire: 0 });
  return { theme, themes: next.data.themes };
}

const addThemeSchema = z.object({ name: z.string().trim().min(1, "Type the theme's name.").max(40, "At most 40 characters.") });

/** The tours and pages the home page screen can choose from. */
export async function homeOptions(user: SessionUser): Promise<HomeOptions> {
  requireHome(user, "view");
  const db = getDb();
  const [tours, pages] = await Promise.all([
    db.tour.findMany({ select: { slug: true, title: true, status: true }, orderBy: [{ title: "asc" }, { slug: "asc" }] }),
    linkablePages(),
  ]);
  return { tours: tours.map((t) => ({ value: t.slug, label: `${t.title || t.slug}${t.status === "draft" ? " (draft)" : ""}` })), pages };
}

async function linkablePages(): Promise<LinkablePage[]> {
  const db = getDb();
  const [pages, cabs] = await Promise.all([
    db.page.findMany({ select: { path: true, title: true, status: true, content: true } }),
    db.cabPage.findMany({ select: { slug: true, title: true, status: true, content: true } }),
  ]);
  const entry = (value: string, title: string, status: string, image: unknown): LinkablePage => ({
    value,
    title,
    label: `${title} (${value})${status === "draft" ? " · draft" : ""}`,
    image: typeof image === "string" && image ? image : null,
  });
  return [
    ...pages.map((p) => entry(p.path, p.title, p.status, (p.content as { hero?: { src?: unknown } | null })?.hero?.src)),
    ...cabs.map((c) => entry(cabPath(c.slug), c.title, c.status, (c.content as { heroImage?: unknown })?.heroImage)),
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
  home.pageRows.forEach((row, i) =>
    row.cards.forEach((card, j) => {
      if (!paths.has(card.href)) broken[`pageRows.${i}.cards.${j}.href`] = "Choose a page that exists.";
    }),
  );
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
