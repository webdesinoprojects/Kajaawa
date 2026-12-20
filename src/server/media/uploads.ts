import "server-only";
import { mkdir, open, readdir, unlink } from "node:fs/promises";
import path from "node:path";
import sharp, { type OutputInfo, type Sharp } from "sharp";
import type { PhotoKind } from "@/server/media/image-file";
import { ApiError } from "@/server/utils/api-error";
import { UPLOADS_PREFIX, uploadCopySizes } from "@/ui/upload-photos";

/**
 * Photos uploaded in the admin, saved on our own server like WordPress did (dev/HANDOFF-images.md,
 * 19 Dec 2026), instead of Cloudinary:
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

/** Saves an uploaded photo (already checked: its kind is from its bytes) and its smaller copies. */
export async function saveUpload(input: Buffer, fileName: string, kind: PhotoKind, now = new Date()): Promise<SavedUpload> {
  let source = input;
  let format: Format = kind === "png" ? "png" : kind === "webp" ? "webp" : "jpg";
  if (kind === "heic") {
    // sharp's build can't read iPhone HEIC; this converter can (WebAssembly, on the server only).
    const { default: convert } = await import("heic-convert");
    try {
      source = Buffer.from(await convert({ buffer: input, format: "JPEG", quality: 0.92 }));
    } catch (error) {
      console.error("[media] HEIC conversion failed:", error);
      throw ApiError.validation({ file: "This HEIC photo couldn't be read. Save it as JPG and try again." });
    }
    format = "jpg";
  }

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

  const root = uploadsDir();
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const dir = inside(root, path.join(root, year, month));
  await mkdir(dir, { recursive: true });

  // The first free name: "umiam-lake", then "umiam-lake-1", "-2"…
  const base = cleanUploadName(fileName);
  const copies = uploadCopySizes(photo.info.width, photo.info.height);
  const written: string[] = [];
  let name = "";
  for (let n = 0; n < 1000 && !name; n++) {
    const candidate = n ? `${base}-${n}` : base;
    try {
      const file = inside(root, path.join(dir, `${candidate}.${format}`));
      await writeNew(file, photo.data);
      written.push(file);
      name = candidate;
    } catch (error) {
      if (!isTaken(error)) throw error;
    }
  }
  if (!name) throw ApiError.conflict("Too many photos with this name this month. Rename the file and try again.");

  try {
    for (const c of copies) {
      const data = await encode(sharp(source).rotate().resize({ width: c.width, height: c.height, fit: "fill" }), format).toBuffer();
      const file = inside(root, path.join(dir, `${name}-${c.width}x${c.height}.${format}`));
      await writeNew(file, data);
      written.push(file);
    }
  } catch (error) {
    // All or nothing: a half-made photo is taken away again.
    await Promise.all(written.map((f) => unlink(f).catch(() => undefined)));
    throw error;
  }

  return { url: `${UPLOADS_PREFIX}${year}/${month}/${name}.${format}`, width: photo.info.width, height: photo.info.height, bytes: photo.data.length };
}

/**
 * Deletes an uploaded photo and every smaller copy of it ("<name>-<w>x<h>.<ext>" beside it).
 * A file that is already gone counts as deleted.
 */
export async function deleteUpload(url: string): Promise<void> {
  if (!url.startsWith(UPLOADS_PREFIX)) throw new ApiError(400, "BAD_REQUEST", "That photo isn't in the uploads folder.");
  const root = uploadsDir();
  const file = inside(root, path.join(root, ...decodeURIComponent(url.slice(UPLOADS_PREFIX.length)).split("/")));
  const dir = path.dirname(file);
  const { name, ext } = path.parse(file);
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const copy = new RegExp(`^${escaped}-\\d+x\\d+${ext.replace(".", "\\.")}$`, "i");
  const siblings = await readdir(dir).catch(() => [] as string[]);
  const targets = [file, ...siblings.filter((f) => copy.test(f)).map((f) => inside(root, path.join(dir, f)))];
  for (const target of targets) {
    await unlink(target).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
    });
  }
}
