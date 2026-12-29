import "server-only";
import { isUploadPath } from "@/ui/upload-photos";
import { nextAddressNumber } from "@/server/content/address-code";
import { recordAudit, diffFields } from "@/features/audit/server/audit.service";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import { assertCanChange, hasPermission } from "@/server/auth/permissions";
import { isUuid } from "@/server/db/ids";
import { containsAny } from "@/server/db/paged-list";
import { getDb } from "@/server/db/prisma";
import { isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import { deleteUpload, replaceUpload, saveUpload } from "@/server/media/uploads";
import { knownUploadCopies, uploadCopySizes } from "@/ui/upload-photos";
import { photoKindOf } from "@/server/media/image-file";
import { ApiError } from "@/server/utils/api-error";
import type { ListQuery } from "@/server/utils/list-query";
import { GALLERY_PAGE_SIZE, GALLERY_WEBP_ONLY, MAX_PHOTO_BYTES, MEDIA_USED_ON, nameFromFile, PHOTO_TYPES_TEXT, photoTextSchema, saveMediaSchema, thumbnailUrl, type MediaFilter, type MediaUsedOn } from "../media-admin.schema";
import type { AdminMedia, AdminMediaDetail, MediaList } from "../media-admin.types";
import { findPhotoUses, type UsageMap } from "./media-usage";
import { refreshPhotoText } from "./photo-text";

/**
 * The photo gallery (PostgreSQL `media`; uploaded files are in the uploads folder on our
 * own server, /wp-content/uploads/YYYY/MM/…, since 19 Dec 2026). Every
 * function takes the logged-in user. Any staff member may list and upload (decision
 * 10.28); renaming, describing and replacing need gallery:edit, or gallery:edit_own for the photos
 * they uploaded. Only the role admin deletes (client request, 29 Dec 2026).
 */

type StoredMedia = {
  id: string;
  kind: "upload" | "old_site";
  url: string;
  publicId: string | null;
  fileName: string;
  alt: string;
  title: string;
  width: number | null;
  height: number | null;
  bytes: number | null;
  uploadedById: string | null;
  uploadedByName: string | null;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * One page of the gallery, newest first. Tabs: all, uploaded, old-site, not used
 * (uploads no content uses), no description. Search: name, description or title.
 *
 * `usedOn`: only photos on that part of the site; the tabs then count only those.
 *
 * `countUses: false` (the editors' photo picker) skips reading all content to find where
 * photos are used; `usedCount` and the "unused" count are then 0.
 */
export async function listMedia(query: ListQuery<MediaFilter>, { countUses = true, usedOn = null }: { countUses?: boolean; usedOn?: MediaUsedOn | null } = {}): Promise<MediaList> {
  const db = getDb();
  const needUses = countUses || query.status === "unused" || usedOn !== null;
  const uses = needUses ? await findPhotoUses() : (new Map() as UsageMap);
  const on = usedOn ? { url: { in: [...uses].filter(([, places]) => places.some((p) => p.on === usedOn)).map(([url]) => url) } } : {};
  const unused = { kind: "upload" as const, url: { notIn: [...uses.keys()] } };
  const filter =
    query.status === "uploaded" ? { kind: "upload" as const } : query.status === "old_site" ? { kind: "old_site" as const } : query.status === "unused" ? unused : query.status === "no_alt" ? { alt: "" } : {};
  const where = { AND: [on, filter, containsAny(query.q, ["fileName", "alt", "title"])] };

  const [rows, total, uploaded, oldSite, notUsed, noAlt, addresses] = await Promise.all([
    db.media.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (query.page - 1) * GALLERY_PAGE_SIZE, take: GALLERY_PAGE_SIZE }),
    db.media.count({ where }),
    db.media.count({ where: { AND: [on, { kind: "upload" }] } }),
    db.media.count({ where: { AND: [on, { kind: "old_site" }] } }),
    needUses ? db.media.count({ where: { AND: [on, unused] } }) : 0,
    db.media.count({ where: { AND: [on, { alt: "" }] } }),
    countUses ? db.media.findMany({ select: { url: true } }) : null,
  ]);

  const usedOnCounts = addresses && (Object.fromEntries(MEDIA_USED_ON.map((id) => [id, 0])) as Record<MediaUsedOn, number>);
  if (usedOnCounts) for (const { url } of addresses) for (const id of new Set(uses.get(url)?.map((p) => p.on))) usedOnCounts[id] += 1;

  return {
    items: rows.map((row) => toAdmin(row, uses.get(row.url)?.length ?? 0)),
    total,
    page: query.page,
    pageCount: Math.max(1, Math.ceil(total / GALLERY_PAGE_SIZE)),
    counts: { all: uploaded + oldSite, uploaded, old_site: oldSite, unused: notUsed, no_alt: noAlt },
    usedOn: usedOnCounts,
  };
}

/** One photo with the list of places it is used, or 404. */
export async function getMedia(id: string): Promise<AdminMediaDetail> {
  const row = await findById(id);
  const uses = (await findPhotoUses()).get(row.url) ?? [];
  return { ...toAdmin(row, uses.length), uses };
}

/**
 * Adds one photo with its description (required) and title: checks those, its size and
 * its real type (from its bytes), saves it and its smaller copies as WebP at /images/
 * (src/server/media/uploads.ts), then saves the row. If saving the row fails the files are
 * removed again.
 */
export async function uploadMedia(user: SessionUser, file: File, rawText: unknown, { webpOnly = false } = {}): Promise<AdminMedia> {
  const text = photoTextSchema.safeParse(rawText);
  if (!text.success) {
    const fields = issueFields(text.error);
    throw ApiError.validation(fields, Object.values(fields)[0]);
  }
  const refuse = (message: string) => ApiError.validation({ file: message }, message);
  if (file.size === 0) throw refuse("This file is empty.");
  if (file.size > MAX_PHOTO_BYTES) throw refuse(`Over ${MAX_PHOTO_BYTES / 1024 / 1024} MB. Make the photo smaller and try again.`);
  const kind = photoKindOf(new Uint8Array(await file.slice(0, 4096).arrayBuffer()));
  if (!kind) throw refuse(`Not a photo the gallery takes. Use ${PHOTO_TYPES_TEXT}.`);
  // The Gallery screen's upload box: WebP only, by the file's bytes (20 Dec 2026).
  if (webpOnly && kind !== "webp") throw refuse(GALLERY_WEBP_ONLY);

  // Named after its title, else its file name, plus the next photo code: /images/red-fort-i101.webp (21 Dec 2026).
  const name = text.data.title?.trim() || file.name || "photo";
  const stored = await saveUpload(Buffer.from(await file.arrayBuffer()), name, kind, await nextAddressNumber("image"));
  let row: StoredMedia;
  try {
    row = await getDb().media.create({
      data: {
        kind: "upload",
        url: stored.url,
        fileName: nameFromFile(file.name),
        alt: text.data.alt,
        title: text.data.title,
        width: stored.width,
        height: stored.height,
        bytes: stored.bytes || null,
        uploadedById: user.id,
        uploadedByName: user.name.slice(0, 80),
      },
    });
  } catch (error) {
    await deleteUpload(stored.url).catch((cleanup: unknown) => console.error(`[media] ${stored.url} is in the uploads folder but not in the gallery:`, cleanup));
    throw error;
  }

  await recordAudit(user, { action: "media.upload", target: { type: "media", id: row.id, label: row.fileName } });
  refreshPhotoText();
  return toAdmin(row, 0);
}

/** Changes a photo's name, description and title. `version` must match, or 409. */
export async function updateMedia(user: SessionUser, id: string, raw: unknown): Promise<AdminMediaDetail> {
  if (!hasPermission(user, "gallery:edit_own")) throw ApiError.forbidden();
  const body = saveMediaSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const before = await findById(id);
  assertCanChange(user, "gallery", before.uploadedById);

  try {
    const row = await getDb().media.update({
      where: { id: before.id, updatedAt: new Date(body.data.version) },
      data: { fileName: body.data.fileName, alt: body.data.alt, title: body.data.title, updatedById: user.id, updatedByName: user.name.slice(0, 80) },
    });
    const changes = diffFields(before, row, ["fileName", "alt", "title"]);
    if (changes.length) await recordAudit(user, { action: "media.update", target: { type: "media", id, label: row.fileName }, changes });
    if (changes.some((c) => c.field === "alt" || c.field === "title")) refreshPhotoText();
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) {
      throw ApiError.conflict("Someone else changed this photo after you opened it. Reload the page, then make your change again.");
    }
    throw error;
  }
  return getMedia(id);
}

/**
 * Puts a new picture at a photo's address (client request, 21 Dec 2026): the address, name,
 * description and title stay; only the picture changes, on every page using it. WebP files
 * only, like the Gallery's upload box; saved in the address's own kind. Its smaller copies are
 * made again under their names (src/server/media/uploads.ts replaceUpload); the previous files
 * are kept for undoing. Old site photos and uploads alike. Needs gallery:edit.
 */
export async function replaceMedia(user: SessionUser, id: string, file: File): Promise<AdminMediaDetail> {
  if (!hasPermission(user, "gallery:edit_own")) throw ApiError.forbidden();
  const refuse = (message: string) => ApiError.validation({ file: message }, message);
  if (file.size === 0) throw refuse("This file is empty.");
  if (file.size > MAX_PHOTO_BYTES) throw refuse(`Over ${MAX_PHOTO_BYTES / 1024 / 1024} MB. Make the photo smaller and try again.`);
  const kind = photoKindOf(new Uint8Array(await file.slice(0, 4096).arrayBuffer()));
  if (kind !== "webp") throw refuse(GALLERY_WEBP_ONLY);
  const row = await findById(id);
  assertCanChange(user, "gallery", row.uploadedById);

  // The copies the pages ask for: the old site's (size list), or an upload's (from its size).
  const expected = row.kind === "old_site" ? knownUploadCopies(row.url) : row.width && row.height ? uploadCopySizes(row.width, row.height) : [];
  const replaced = await replaceUpload(row.url, Buffer.from(await file.arrayBuffer()), kind, expected, row.kind === "upload");

  await getDb().media.update({
    where: { id: row.id },
    data: { width: replaced.width, height: replaced.height, bytes: replaced.bytes, updatedById: user.id, updatedByName: user.name.slice(0, 80) },
  });
  await recordAudit(user, {
    action: "media.replace",
    target: { type: "media", id: row.id, label: row.fileName },
    changes: [{ field: "size", before: row.width && row.height ? `${row.width}×${row.height}` : null, after: `${replaced.width}×${replaced.height}` }],
  });
  if (replaced.backup) console.info(`[media] ${row.url} replaced; the previous files are in ${replaced.backup}`);
  // The pages work out an upload's copies from its size: they pick up the new one.
  refreshPhotoText();
  return getMedia(id);
}

/**
 * Deletes any photo for good, its files too: uploads and old site photos. Role admin only; staff
 * replace a photo instead (client request, 29 Dec 2026). While it is used it is refused unless
 * `evenIfUsed`, which the screen sends after showing the admin where: those places lose it.
 */
export async function deleteMedia(user: SessionUser, id: string, { evenIfUsed = false } = {}): Promise<void> {
  if (!user.active || user.role !== "admin") throw ApiError.forbidden("Only an admin can delete photos. You can replace this one instead.");
  const row = await findById(id);
  if (!isUploadPath(row.url)) throw ApiError.conflict("This photo isn't in the uploads folders, so it can't be deleted here.");
  const uses = (await findPhotoUses()).get(row.url) ?? [];
  if (uses.length && !evenIfUsed) {
    throw ApiError.conflict(`This photo is used in ${uses.length === 1 ? "1 place" : `${uses.length} places`}: ${uses.map((u) => u.label).join(", ")}. Reload the page to see them, then delete it again if you are sure.`);
  }

  // The files first: if that fails the photo stays in the gallery and can be tried again.
  await deleteUpload(row.url);
  try {
    await getDb().media.delete({ where: { id: row.id } });
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) return;
    throw error;
  }
  await recordAudit(user, { action: "media.delete", target: { type: "media", id, label: row.fileName } });
  refreshPhotoText();
}

async function findById(id: string): Promise<StoredMedia> {
  if (!isUuid(id)) throw ApiError.notFound("No photo with this id.");
  const row = await getDb().media.findUnique({ where: { id } });
  if (!row) throw ApiError.notFound("No photo with this id.");
  return row;
}

function toAdmin(row: StoredMedia, usedCount: number): AdminMedia {
  return {
    id: row.id,
    kind: row.kind,
    url: row.url,
    thumbnail: thumbnailUrl(row.url, 400, row.kind === "upload" && row.width && row.height ? { width: row.width, height: row.height } : undefined),
    fileName: row.fileName,
    alt: row.alt,
    title: row.title,
    width: row.width,
    height: row.height,
    bytes: row.bytes,
    uploadedBy: row.uploadedByName,
    uploadedById: row.uploadedById,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    version: row.updatedAt.toISOString(),
    usedCount,
  };
}
