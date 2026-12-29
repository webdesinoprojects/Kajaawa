import "server-only";
import { copyFile, mkdir, open, readdir, rename, unlink } from "node:fs/promises";
import path from "node:path";
import sharp, { type OutputInfo, type Sharp } from "sharp";
import type { PhotoKind } from "@/server/media/image-file";
import { withAddressCode } from "@/content/address-codes";
import { ApiError } from "@/server/utils/api-error";
import { IMAGES_PREFIX, UPLOADS_PREFIX, uploadCopySizes } from "@/ui/upload-photos";

/**
 * Photos uploaded in the admin, saved on our own server (dev/HANDOFF-images.md, 19 Dec 2026).
 *
 * Since 21 Dec 2026 a new upload is saved in the client's address style, always as WebP, named
 * after its title (else its file name) plus the photo code:
 *
 *   <IMAGES_DIR>/red-fort-i101.webp            → /images/red-fort-i101.webp
 *   <IMAGES_DIR>/red-fort-i101-768x480.webp      (smaller copies, see uploadCopySizes)
 *
 * IMAGES_DIR is the folder the web server serves at /images/; without it, "<UPLOADS_DIR>-images"
 * (/var/www/kajaawa-uploads-images) when UPLOADS_DIR is set, else public/images/ (npm run dev,
 * git-ignored). Like the uploads folder it is outside the app, so deploys never touch it, and it
 * is the only copy of these photos: it must be in the server's backup.
 *
 * Earlier uploads, and the old site's photos, stay where they were (they can still be replaced
 * and deleted):
 *
 *   <UPLOADS_DIR>/2026/12/umiam-lake.jpg        → /wp-content/uploads/2026/12/umiam-lake.jpg
 *   <UPLOADS_DIR>/2026/12/umiam-lake-768x512.jpg  (smaller copies, see uploadCopySizes)
 *
 * On the server UPLOADS_DIR is the folder nginx serves at /wp-content/uploads/
 * (/var/www/kajaawa-uploads), outside the app, so deploys never touch it. It is the only copy
 * of these photos: it must be in the server's backup. Without UPLOADS_DIR (npm run dev) photos
 * go to public/wp-content/uploads/, which Next.js serves (git-ignored).
 *
 * Rules: the name is the cleaned file name, with -1, -2… when taken; a file is never
 * overwritten (a published address must keep showing the same photo); the longest side is at
 * most 2560 px; HEIC becomes JPG; camera and GPS data are not kept; the folder never comes
 * from the upload, and every path is checked to stay inside UPLOADS_DIR.
 */

/** The longest side a photo is kept at (decision 10.30). */
const MAX_SIDE = 2560;
const QUALITY = 82;

export type SavedUpload = { url: string; width: number; height: number; bytes: number };

/** Where uploads are saved. */
export function uploadsDir(): string {
  const configured = process.env.UPLOADS_DIR?.trim();
  return path.resolve(configured || path.join(process.cwd(), "public", "wp-content", "uploads"));
}

/** Where new uploads are saved (/images/…, 21 Dec 2026). */
export function imagesDir(): string {
  const own = process.env.IMAGES_DIR?.trim();
  if (own) return path.resolve(own);
  if (process.env.UPLOADS_DIR?.trim()) return `${uploadsDir()}-images`;
  return path.resolve(process.cwd(), "public", "images");
}

/** The folder a photo address lives in, and its path inside it; null for any other address. */
function located(url: string): { root: string; rel: string } | null {
  const clean = (rest: string) => decodeURIComponent(rest).replace(/[?#].*$/, "");
  if (url.startsWith(UPLOADS_PREFIX)) return { root: uploadsDir(), rel: clean(url.slice(UPLOADS_PREFIX.length)) };
  if (url.startsWith(IMAGES_PREFIX)) return { root: imagesDir(), rel: clean(url.slice(IMAGES_PREFIX.length)) };
  return null;
}

/** Refuses any path that would land outside the uploads folder. */
function inside(root: string, target: string): string {
  const resolved = path.resolve(target);
  const rel = path.relative(root, resolved);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) throw new ApiError(400, "BAD_REQUEST", "That photo address isn't in the uploads folder.");
  return resolved;
}

/**
 * The cleaned file name without its extension: small letters, numbers and dashes. A name
 * that ends like a WordPress copy ("-300x200") or "-scaled" gets "-photo" added, so it can't
 * be taken for a copy of another photo.
 */
export function cleanUploadName(fileName: string): string {
  let base = fileName
    .replace(/\.[^.]*$/, "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "");
  if (!base) base = "photo";
  if (/-\d+x\d+$/.test(base) || /-scaled$/.test(base)) base = `${base}-photo`;
  return base;
}

type Format = "jpg" | "png" | "webp";

/** Encodes in the photo's own kind (HEIC was turned into JPG before). Metadata is dropped (sharp's default). */
function encode(image: Sharp, format: Format): Sharp {
  if (format === "png") return image.png({ compressionLevel: 9 });
  if (format === "webp") return image.webp({ quality: QUALITY });
  return image.jpeg({ quality: QUALITY, mozjpeg: true });
}

/** Writes a new file; fails (EEXIST) rather than overwrite one. */
async function writeNew(file: string, data: Buffer): Promise<void> {
  const handle = await open(file, "wx");
  try {
    await handle.writeFile(data);
  } finally {
    await handle.close();
  }
}

const isTaken = (error: unknown) => (error as NodeJS.ErrnoException)?.code === "EEXIST";

/**
 * Saves an uploaded photo (already checked: its kind is from its bytes) and its smaller copies
 * at /images/<name>-i<number>.webp. `name` is the photo's title, else its file name; `number`
 * is the next photo code (src/server/content/address-code.ts).
 */
export async function saveUpload(input: Buffer, name: string, kind: PhotoKind, number: number): Promise<SavedUpload> {
  let source = input;
  if (kind === "heic") {
    // sharp's build can't read iPhone HEIC; this converter can (WebAssembly, on the server only).
    const { default: convert } = await import("heic-convert");
    try {
      source = Buffer.from(await convert({ buffer: input, format: "JPEG", quality: 0.92 }));
    } catch (error) {
      console.error("[media] HEIC conversion failed:", error);
      throw ApiError.validation({ file: "This HEIC photo couldn't be read. Save it as JPG and try again." });
    }
  }

  // Every new upload is WebP (client's address style, 21 Dec 2026), whatever was uploaded.
  const format: Format = "webp";
  let photo: { data: Buffer; info: OutputInfo };
  try {
    // rotate(): turns the photo the way the camera held it, before the camera data is dropped.
    photo = await encode(sharp(source, { failOn: "error" }).rotate().resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true }), format).toBuffer({
      resolveWithObject: true,
    });
  } catch (error) {
    console.error("[media] Couldn't read the photo:", error);
    throw ApiError.validation({ file: "This photo couldn't be read. It may be damaged; try another file." });
  }

  const root = imagesDir();
  await mkdir(root, { recursive: true });
  // The code makes the name unique; a file is still never overwritten (writeNew).
  const base = withAddressCode(cleanUploadName(name), "image", number);
  const copies = uploadCopySizes(photo.info.width, photo.info.height);
  const written: string[] = [];
  try {
    const file = inside(root, path.join(root, `${base}.${format}`));
    await writeNew(file, photo.data);
    written.push(file);
    for (const c of copies) {
      const data = await encode(sharp(source).rotate().resize({ width: c.width, height: c.height, fit: "fill" }), format).toBuffer();
      const copy = inside(root, path.join(root, `${base}-${c.width}x${c.height}.${format}`));
      await writeNew(copy, data);
      written.push(copy);
    }
  } catch (error) {
    // All or nothing: a half-made photo is taken away again.
    await Promise.all(written.map((f) => unlink(f).catch(() => undefined)));
    if (isTaken(error)) throw ApiError.conflict("A photo with this name is already there. Try again.");
    throw error;
  }

  return { url: `${IMAGES_PREFIX}${base}.${format}`, width: photo.info.width, height: photo.info.height, bytes: photo.data.length };
}

/** Saves an uploaded background film as it is (already checked, film-file.ts) at /images/<name>-i<number>.<kind>. Gives its address. */
export async function saveFilm(data: Buffer, fileName: string, kind: "mp4" | "webm", number: number): Promise<string> {
  const root = imagesDir();
  await mkdir(root, { recursive: true });
  const base = withAddressCode(cleanUploadName(fileName), "image", number);
  const file = inside(root, path.join(root, `${base}.${kind}`));
  try {
    await writeNew(file, data);
  } catch (error) {
    if (isTaken(error)) throw ApiError.conflict("A film with this name is already there. Try again.");
    // Half-written (a full disk, say): taken away again.
    await unlink(file).catch(() => undefined);
    throw error;
  }
  return `${IMAGES_PREFIX}${base}.${kind}`;
}

/**
 * Deletes an uploaded photo and every smaller copy of it ("<name>-<w>x<h>.<ext>" beside it).
 * A file that is already gone counts as deleted.
 */
export async function deleteUpload(url: string): Promise<void> {
  const where = located(url);
  if (!where) throw new ApiError(400, "BAD_REQUEST", "That photo isn't in the uploads folder.");
  const { root } = where;
  const file = inside(root, path.join(root, ...where.rel.split("/")));
  const dir = path.dirname(file);
  const { name, ext } = path.parse(file);
  // WordPress names the copies of "x-scaled.jpg" "x-300x200.jpg".
  const escaped = name.replace(/-scaled$/i, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const copy = new RegExp(`^${escaped}-\\d+x\\d+${ext.replace(".", "\\.")}$`, "i");
  const siblings = await readdir(dir).catch(() => [] as string[]);
  const targets = [file, ...siblings.filter((f) => copy.test(f)).map((f) => inside(root, path.join(dir, f)))];
  for (const target of targets) {
    await unlink(target).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
    });
  }
}

// ─── Replacing a photo, keeping its address (client request, 21 Dec 2026) ─────────

/**
 * Where a replaced photo's previous files are kept, so a wrong replacement can be undone by
 * copying them back: outside the folder the web server shows. UPLOADS_BACKUP_DIR, else
 * "<UPLOADS_DIR>-replaced" (/var/www/kajaawa-uploads-replaced), else .uploads-replaced in the
 * project (npm run dev; git-ignored).
 */
export function replacedDir(): string {
  const own = process.env.UPLOADS_BACKUP_DIR?.trim();
  if (own) return path.resolve(own);
  if (process.env.UPLOADS_DIR?.trim()) return `${uploadsDir()}-replaced`;
  return path.resolve(process.cwd(), ".uploads-replaced");
}

/** The kind of file an address is, from its extension; the new photo is saved as that kind. */
function formatOf(file: string): Format | null {
  const ext = path.extname(file).toLowerCase();
  if (ext === ".jpg" || ext === ".jpeg") return "jpg";
  if (ext === ".png") return "png";
  if (ext === ".webp") return "webp";
  return null;
}

export type ReplacedUpload = SavedUpload & { copies: number; backup: string | null };

/**
 * Puts a new picture at an existing photo's address (/images/<name>.webp, or /wp-content/uploads/YYYY/MM/<name>.<ext>):
 * the address and its file name stay; only the picture changes. The file keeps its own kind
 * (a .jpg address stays a real JPG, whatever was uploaded), at most 2560 px, without camera data.
 *
 * Every smaller copy is made again under the same name: each "<name>-<w>x<h>" beside it
 * (WordPress's too) and those in `copies`, filled exactly at its size, cropped from the middle
 * when the new picture has another shape (user's decision). `ownSizes`: also the copies the
 * pages expect for the new picture's own size (photos uploaded in the admin, upload-photos.ts).
 *
 * The previous files are copied to replacedDir() first. The new files are written beside the
 * old ones and only then moved into place, so a failure leaves the photo as it was.
 */
export async function replaceUpload(url: string, input: Buffer, kind: PhotoKind, copies: readonly { width: number; height: number }[], ownSizes: boolean, now = new Date()): Promise<ReplacedUpload> {
  const where = located(url);
  if (!where) throw ApiError.conflict("Only photos in the uploads folders (/images/… or /wp-content/uploads/…) can be replaced.");
  const { root, rel } = where;
  const file = inside(root, path.join(root, ...rel.split("/")));
  const format = formatOf(file);
  if (!format) throw ApiError.conflict("This photo's address isn't a JPG, PNG or WebP file, so it can't be replaced here.");
  const dir = path.dirname(file);
  const { name, ext } = path.parse(file);

  let source = input;
  if (kind === "heic") {
    const { default: convert } = await import("heic-convert");
    source = Buffer.from(await convert({ buffer: input, format: "JPEG", quality: 0.92 }));
  }
  let photo: { data: Buffer; info: OutputInfo };
  try {
    photo = await encode(sharp(source, { failOn: "error" }).rotate().resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true }), format).toBuffer({
      resolveWithObject: true,
    });
  } catch (error) {
    console.error("[media] Couldn't read the new photo:", error);
    throw ApiError.validation({ file: "This photo couldn't be read. It may be damaged; try another file." });
  }

  // The copies to make: those already beside it, those the pages expect, and (admin uploads) the new size's own.
  const copyPattern = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}-(\\d+)x(\\d+)${ext.replace(".", "\\.")}$`, "i");
  const siblings = await readdir(dir).catch(() => [] as string[]);
  const sizes = new Map<string, { width: number; height: number }>();
  const add = (c: { width: number; height: number }) => sizes.set(`${c.width}x${c.height}`, c);
  for (const f of siblings) {
    const m = copyPattern.exec(f);
    if (m) add({ width: Number(m[1]), height: Number(m[2]) });
  }
  copies.forEach(add);
  if (ownSizes) uploadCopySizes(photo.info.width, photo.info.height).forEach(add);

  // The previous files, kept for undoing: <replacedDir>/<time>/YYYY/MM/<name>…
  const stamp = now.toISOString().replace(/[:.]/g, "-");
  const backupRoot = replacedDir();
  // /images/ photos in their own folder there, apart from the uploads folder's YYYY/MM.
  const backup = path.join(backupRoot, stamp, url.startsWith(IMAGES_PREFIX) ? "images" : "", path.dirname(rel));
  const previous = [path.basename(file), ...[...sizes.keys()].map((size) => `${name}-${size}${ext}`)].filter((f) => siblings.includes(f));
  if (previous.length) {
    await mkdir(backup, { recursive: true });
    for (const f of previous) await copyFile(path.join(dir, f), path.join(backup, f));
  }

  // New files beside the old ones first (hidden names), then moved into place.
  await mkdir(dir, { recursive: true });
  const temp = (target: string) => path.join(dir, `.${path.basename(target)}.${stamp}.new`);
  const written: { temp: string; target: string }[] = [];
  try {
    const put = async (target: string, data: Buffer) => {
      const t = inside(root, temp(target));
      await writeNew(t, data);
      written.push({ temp: t, target: inside(root, target) });
    };
    await put(file, photo.data);
    for (const c of sizes.values()) {
      const data = await encode(sharp(source).rotate().resize({ width: c.width, height: c.height, fit: "cover", position: "centre" }), format).toBuffer();
      await put(path.join(dir, `${name}-${c.width}x${c.height}${ext}`), data);
    }
  } catch (error) {
    await Promise.all(written.map((w) => unlink(w.temp).catch(() => undefined)));
    throw error;
  }
  for (const w of written) await rename(w.temp, w.target);

  return { url, width: photo.info.width, height: photo.info.height, bytes: photo.data.length, copies: sizes.size, backup: previous.length ? backup : null };
}
