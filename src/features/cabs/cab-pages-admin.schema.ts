/**
 * What the admin sends when it saves a cab page, the /cars/ page or the cab booking
 * form. Safe for the browser. The content itself is checked by the schemas in
 * src/content/cabs/schema.ts.
 */
import { z } from "zod";
import { cabFormSchema, cabIndexSchema, cabPageSchema, type CabForm, type CabIndexPage, type CabPage } from "@/content/cabs/schema";
import { checkDraft } from "@/features/admin-shell/draft-check";
import { issueFields } from "@/features/experiences/experiences-admin.schema";

export const CAB_PAGE_STATUS_LIST = ["published", "draft"] as const;
export type AdminCabPageStatus = (typeof CAB_PAGE_STATUS_LIST)[number];

export const CAB_PAGE_STATUS_LABELS: Record<AdminCabPageStatus, string> = { published: "Published", draft: "Draft" };

const version = z.string().min(1, "Missing version. Reload the page and try again.");

/** PUT a cab page: the whole page plus the version the editor started from. */
export const saveCabPageSchema = z.object({
  page: z.unknown(),
  /** `version` from the last read. A save is refused if someone saved in between. */
  version,
});

/** POST: a new cab page (starts as a draft). */
export const createCabPageSchema = z.object({ page: z.unknown() });

/** PATCH: publish or unpublish. */
export const cabPageStatusSchema = z.object({ status: z.enum(CAB_PAGE_STATUS_LIST) });

/** PUT the /cars/ page or the cab form: the whole record plus its version. */
export const saveCabSettingSchema = z.object({ content: z.unknown(), version });

type Checked<T> = { ok: true; value: T } | { ok: false; fields: Record<string, string> };

function check<T>(schema: z.ZodType<T>, raw: unknown): Checked<T> {
  const parsed = schema.safeParse(raw);
  if (parsed.success) return { ok: true, value: parsed.data };
  return { ok: false, fields: issueFields(parsed.error) };
}

/**
 * A cab page's own data. Whether the tours in its rails exist is checked separately on
 * the server. Field errors are keyed by path, e.g. "blocks.3.content.0.href".
 */
export const checkCabPage = (raw: unknown): Checked<CabPage> => check(cabPageSchema, raw);
/** The check for saving a draft cab page: it needs only a title and an address; boxes still empty stay empty. */
export function checkCabPageDraft(raw: unknown): Checked<CabPage> {
  const checked = checkDraft(cabPageSchema, raw, { always: ["title", "slug"] });
  return checked.ok ? { ok: true, value: checked.data } : { ok: false, fields: issueFields(checked.error) };
}
/** The /cars/ page's own data (tours in its rails are checked on the server). */
export const checkCabIndex = (raw: unknown): Checked<CabIndexPage> => check(cabIndexSchema, raw);
/** The cab booking form's options. */
export const checkCabForm = (raw: unknown): Checked<CabForm> => check(cabFormSchema, raw);

export { issueFields };
