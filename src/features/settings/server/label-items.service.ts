import "server-only";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { labelsSchema } from "@/content/labels/schema";
import { SETTING_KEYS } from "@/content/settings/schema";
import { recordAudit } from "@/features/audit/server/audit.service";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import { EXPERIENCES_TAG } from "@/features/experiences/server/experiences.service";
import { TOURS_TAG } from "@/features/tours/server/tours.service";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/server/db/prisma";
import { isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import { ApiError } from "@/server/utils/api-error";
import type { LabelItem, LabelItemKind } from "../label-items.types";

/**
 * Admin → Labels → "Choose tours & experiences": giving one label to many tours and
 * experiences at once, instead of opening each one's editor. Admins only (the Labels
 * page is). Each change is saved like an edit in the item's own editor: the item's
 * history gets a "labels" line and the website's cached tours / experiences expire.
 */

const KINDS = ["tour", "experience"] as const;
const target = z.object({ kind: z.enum(KINDS), slug: z.string().regex(/^[a-z0-9-]+$/) });
const assignSchema = z.object({
  label: z.string().regex(/^[a-z0-9-]+$/),
  add: z.array(target).max(500).default([]),
  remove: z.array(target).max(500).default([]),
});

function requireAdmin(user: SessionUser): void {
  if (!user.active || user.role !== "admin") throw ApiError.forbidden();
}

const labelsOf = (content: unknown): string[] => {
  const list = (content as { labels?: unknown } | null)?.labels;
  return Array.isArray(list) ? list.filter((l): l is string => typeof l === "string") : [];
};

/** Every tour and experience (drafts too, marked) with its labels, A–Z: what the picker lists. */
export async function listLabelItems(user: SessionUser): Promise<LabelItem[]> {
  requireAdmin(user);
  const db = getDb();
  const [tours, experiences] = await Promise.all([
    db.tour.findMany({ select: { slug: true, title: true, status: true, content: true }, orderBy: [{ title: "asc" }, { slug: "asc" }] }),
    db.experience.findMany({ select: { slug: true, title: true, status: true, content: true }, orderBy: [{ title: "asc" }, { slug: "asc" }] }),
  ]);
  const item = (kind: LabelItemKind) => (r: { slug: string; title: string; status: string; content: unknown }): LabelItem => ({
    kind,
    slug: r.slug,
    title: r.title || r.slug,
    draft: r.status === "draft",
    labels: labelsOf(r.content),
  });
  // An experience already moved into the tour list (18 Dec 2026) is listed once, as a tour row.
  const moved = new Set(tours.map((t) => t.slug));
  return [...tours.map(item("tour")), ...experiences.filter((e) => !moved.has(e.slug)).map(item("experience"))];
}

/**
 * Gives `label` to the tours and experiences in `add` and takes it off those in `remove`.
 * Returns the items that changed, as they are now. The label must be saved in Admin →
 * Labels first.
 */
export async function assignLabel(user: SessionUser, raw: unknown): Promise<LabelItem[]> {
  requireAdmin(user);
  const body = assignSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const { label, add, remove } = body.data;

  const db = getDb();
  const stored = await db.contentSetting.findUnique({ where: { key: SETTING_KEYS.labels }, select: { content: true } });
  const known = labelsSchema.safeParse(stored?.content);
  if (!known.success || !known.data.labels.some((l) => l.id === label)) {
    throw ApiError.validation({ label: "This label isn't saved yet. Save the labels first." }, "This label isn't saved yet. Save the labels first.");
  }

  // An item named in both lists ends up without the label (the later instruction wins).
  const wanted = new Map<string, boolean>();
  for (const t of add) wanted.set(`${t.kind}:${t.slug}`, true);
  for (const t of remove) wanted.set(`${t.kind}:${t.slug}`, false);

  const changed: LabelItem[] = [];
  const touched = new Set<LabelItemKind>();
  for (const [key, on] of wanted) {
    const [kind, slug] = key.split(":") as [LabelItemKind, string];
    const row = kind === "tour" ? await db.tour.findUnique({ where: { slug } }) : await db.experience.findUnique({ where: { slug } });
    if (!row) continue; // deleted since the list was opened: nothing to do
    const before = labelsOf(row.content);
    if (before.includes(label) === on) continue;
    const after = on ? [...before, label] : before.filter((l) => l !== label);
    const content = { ...(row.content as object), labels: after } as unknown as Prisma.InputJsonValue;
    const data = { content, updatedById: user.id, updatedByName: user.name };
    try {
      // Saved only if nobody saved this item since it was read (P2025 otherwise).
      if (kind === "tour") await db.tour.update({ where: { id: row.id, updatedAt: row.updatedAt }, data });
      else await db.experience.update({ where: { id: row.id, updatedAt: row.updatedAt }, data });
    } catch (error) {
      if (isPrismaError(error, PRISMA_ERRORS.notFound)) {
        throw ApiError.conflict(`“${row.title}” was changed by someone else while you were choosing. Reload the page and try again.`);
      }
      throw error;
    }
    await recordAudit(user, {
      action: kind === "tour" ? "tour.update" : "experience.update",
      target: { type: kind, id: row.id, label: row.title },
      changes: [{ field: "labels", before: before.join(", "), after: after.join(", ") }],
    });
    touched.add(kind);
    changed.push({ kind, slug, title: row.title || slug, draft: row.status === "draft", labels: after });
  }

  if (touched.has("tour")) revalidateTag(TOURS_TAG, { expire: 0 });
  if (touched.has("experience")) revalidateTag(EXPERIENCES_TAG, { expire: 0 });
  return changed;
}
