import "server-only";
import { ApiError } from "@/server/utils/api-error";

/** Default max request body: 8 KB is plenty for a form, and blocks huge junk payloads. */
const DEFAULT_MAX_BYTES = 8_192;

/**
 * Reads and parses a JSON request body with a size limit.
 * Throws ApiError (413 too large / 400 not JSON) — withErrorHandler turns it into a response.
 */
export async function readJsonBody(request: Request, maxBytes = DEFAULT_MAX_BYTES): Promise<unknown> {
  // Cheap check first: the client's declared size.
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > maxBytes) throw new ApiError(413, "BAD_REQUEST", "This request is too large.");

  // Real check: content-length can be missing or wrong.
  const text = await request.text();
  if (text.length > maxBytes) throw new ApiError(413, "BAD_REQUEST", "This request is too large.");

  try {
    return JSON.parse(text);
  } catch {
    throw ApiError.badRequest("Request body is not valid JSON.");
  }
}

/**
 * The client's IP, used as the rate-limit key.
 * nginx sets X-Real-IP to the address that really connected. Not X-Forwarded-For: nginx adds to
 * what the visitor sent there, so its first entry can be faked to get around the limits.
 */
export function getClientIp(request: Request): string {
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}
