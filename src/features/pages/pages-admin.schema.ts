/**
 * What the admin sends when it adds, saves, publishes or moves a page (the old-site
 * pages in the database, MOVE_PLAN.md). Safe for the browser. The page itself is
 * checked by `pageSchema` (src/content/pages/schema.ts).
 */
import { z } from "zod";
import { FIXED_PAGE_CATEGORIES, MOVED_PAGE_CATEGORIES, type PageCategory } from "@/content/pages/categories";
import { pageSchema, type Page } from "@/content/pages/schema";
import { checkDraft } from "@/features/admin-shell/draft-check";
import { issueFields } from "@/features/experiences/experiences-admin.schema";

export const PAGE_STATUS_LIST = ["published", "draft"] as const;
export type AdminPageStatus = (typeof PAGE_STATUS_LIST)[number];

/** What the admin calls each kind of page. */
export const CATEGORY_LABELS: Record<PageCategory, string> = {
  package_list: "Package list",
  tourism: "Tourism guide",
  places_to_visit: "Places to visit",
  things_to_do: "Things to do",
  route_guide: "Route guide",
  taxi: "Taxi page",
  places: "Places",
  company: "Company",
  legal: "Legal",
};

/**
 * The kinds the Pages screen lists and adds: those in the database, except the fixed
 * company and legal pages (they have their own screen).
 */
export const PAGE_LIST_KINDS = MOVED_PAGE_CATEGORIES.filter((c) => !FIXED_PAGE_CATEGORIES.includes(c));

/** The list's `?kind=` filter: one of the kinds the list shows, or null for all. */
export function pageKindOf(value: unknown): PageCategory | null {
  return PAGE_LIST_KINDS.find((c) => c === value) ?? null;
}

export const PAGE_STATUS_LABELS: Record<AdminPageStatus, string> = { published: "Published", draft: "Draft" };

const version = z.string().min(1, "Missing version. Reload the page and try again.");

/** PUT a page: the whole page plus the version the editor started from. Address and category are kept as saved. */
export const savePageSchema = z.object({ page: z.unknown(), version });

/** POST: a new page (starts as a draft). */
export const createPageSchema = z.object({ page: z.unknown() });

/** PATCH …/status/: publish or unpublish. */
export const pageStatusSchema = z.object({ status: z.enum(PAGE_STATUS_LIST) });

/** PATCH …/address/: move the page to a new address (a 301 redirect is added from the old one). */
export const pageAddressSchema = z.object({ path: z.string().trim().min(1, "Type the new address.").max(160), version });

type Checked<T> = { ok: true; value: T } | { ok: false; fields: Record<string, string> };

/**
 * A page's own data. Whether the tours on it exist, and whether its address is free,
 * are checked separately on the server. Field errors are keyed by path, e.g.
 * "blocks.3.content.0.href".
 */
export function checkPage(raw: unknown): Checked<Page> {
  const parsed = pageSchema.safeParse(raw);
  if (parsed.success) return { ok: true, value: parsed.data };
  return { ok: false, fields: issueFields(parsed.error) };
}

/** The check for saving a draft: it needs only a title, an address and its kind; boxes still empty stay empty. */
export function checkPageDraft(raw: unknown): Checked<Page> {
  const checked = checkDraft(pageSchema, raw, { always: ["title", "path", "category", "layout"] });
  return checked.ok ? { ok: true, value: checked.data } : { ok: false, fields: issueFields(checked.error) };
}

export { issueFields };
