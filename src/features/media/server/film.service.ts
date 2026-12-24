import "server-only";
import { randomUUID } from "node:crypto";
import { recordAudit } from "@/features/audit/server/audit.service";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { nextAddressNumber } from "@/server/content/address-code";
import { checkFilm } from "@/server/media/film-file";
import { saveFilm } from "@/server/media/uploads";
import { ApiError } from "@/server/utils/api-error";
import { FILM_TOO_BIG, MAX_FILM_BYTES } from "../media-admin.schema";

/**
 * Saves a background film uploaded in an editor (24 Dec 2026) and gives its address. Films
 * sit beside the uploaded photos (/images/<name>-i<number>.mp4) but aren't in the Gallery,
 * which only knows photos. The file is kept as it is: the server doesn't shrink films.
 */
export async function uploadFilm(user: SessionUser, file: File): Promise<{ url: string }> {
  const refuse = (message: string) => ApiError.validation({ file: message }, message);
  if (file.size === 0) throw refuse("This file is empty.");
  if (file.size > MAX_FILM_BYTES) throw refuse(FILM_TOO_BIG);
  const data = Buffer.from(await file.arrayBuffer());
  const film = checkFilm(data);
  if (!film.ok) throw refuse(film.message);

  const url = await saveFilm(data, file.name, film.kind, await nextAddressNumber("image"));
  // Films have no record of their own, so the log entry carries a fresh id and the address.
  await recordAudit(user, { action: "media.film_upload", target: { type: "media", id: randomUUID(), label: url } });
  return { url };
}
