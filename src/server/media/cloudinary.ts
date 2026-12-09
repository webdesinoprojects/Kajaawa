import "server-only";
import { createHash } from "node:crypto";
import { getCloudinaryEnv, type CloudinaryEnv } from "@/config/server-env";
import { ApiError } from "@/server/utils/api-error";

/**
 * Cloudinary's upload API, called directly with fetch (no SDK). Every call is signed
 * with the API secret on the server; the browser never sees it and never talks to
 * Cloudinary to upload. https://cloudinary.com/documentation/image_upload_api_reference
 */

/** Uploaded photos go in this folder of the Cloudinary account. */
const FOLDER = "kajaawa";

/** Shrinks a photo on upload so its longest side is at most 2560 px; smaller ones are kept as they are (decision 10.30). */
const SHRINK = "c_limit,w_2560,h_2560";

const TIMEOUT_MS = 60_000;

export type CloudinaryPhoto = { publicId: string; url: string; width: number; height: number; bytes: number };

function env(): CloudinaryEnv {
  const value = getCloudinaryEnv();
  if (!value) throw new ApiError(503, "SERVICE_UNAVAILABLE", "Photo uploads are off: the Cloudinary keys aren't set on the server.");
  return value;
}

/** Cloudinary's signature: the parameters sorted by name, joined, plus the secret, as SHA-1. */
function sign(params: Record<string, string>, secret: string): string {
  const text = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return createHash("sha1").update(text + secret).digest("hex");
}

async function call(path: string, form: FormData): Promise<Record<string, unknown>> {
  const { CLOUDINARY_CLOUD_NAME } = env();
  let res: Response;
  try {
    res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/${path}`, { method: "POST", body: form, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (error) {
    console.error(`[media] Cloudinary ${path} failed to connect:`, error);
    throw new ApiError(503, "SERVICE_UNAVAILABLE", "Couldn't reach Cloudinary. Try again in a moment.");
  }
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown> & { error?: { message?: string } };
  if (!res.ok) {
    console.error(`[media] Cloudinary ${path} answered ${res.status}:`, body.error?.message);
    throw new ApiError(502, "SERVICE_UNAVAILABLE", `Cloudinary refused the ${path === "upload" ? "upload" : "change"}: ${body.error?.message ?? res.status}.`);
  }
  return body;
}

/** Uploads one photo (already checked). HEIC is turned into JPG. */
export async function uploadToCloudinary(file: Blob, fileName: string, toJpg: boolean): Promise<CloudinaryPhoto> {
  const { CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = env();
  const params: Record<string, string> = {
    folder: FOLDER,
    timestamp: String(Math.floor(Date.now() / 1000)),
    transformation: SHRINK,
    unique_filename: "true",
    use_filename: "true",
    ...(toJpg && { format: "jpg" }),
  };
  const form = new FormData();
  for (const [k, v] of Object.entries(params)) form.append(k, v);
  form.append("api_key", CLOUDINARY_API_KEY);
  form.append("signature", sign(params, CLOUDINARY_API_SECRET));
  form.append("file", file, fileName);
  const body = await call("upload", form);
  const { public_id, secure_url, width, height, bytes } = body as { public_id?: unknown; secure_url?: unknown; width?: unknown; height?: unknown; bytes?: unknown };
  if (typeof public_id !== "string" || typeof secure_url !== "string" || typeof width !== "number" || typeof height !== "number") {
    throw new ApiError(502, "SERVICE_UNAVAILABLE", "Cloudinary's answer was missing the photo's details.");
  }
  return { publicId: public_id, url: secure_url, width, height, bytes: typeof bytes === "number" ? bytes : 0 };
}

/** Deletes a photo from Cloudinary for good (and from its delivery cache). "not found" counts as done. */
export async function deleteFromCloudinary(publicId: string): Promise<void> {
  const { CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = env();
  const params = { invalidate: "true", public_id: publicId, timestamp: String(Math.floor(Date.now() / 1000)) };
  const form = new FormData();
  for (const [k, v] of Object.entries(params)) form.append(k, v);
  form.append("api_key", CLOUDINARY_API_KEY);
  form.append("signature", sign(params, CLOUDINARY_API_SECRET));
  const body = await call("destroy", form);
  if (body.result !== "ok" && body.result !== "not found") {
    throw new ApiError(502, "SERVICE_UNAVAILABLE", `Cloudinary didn't delete the photo (${String(body.result)}).`);
  }
}
