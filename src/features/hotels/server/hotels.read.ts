import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { hotelSchema } from "@/content/hotels/schema";
import { getDb } from "@/server/db/prisma";
import type { PublicHotel } from "../hotel-card.types";
import { HOTELS_TAG } from "./hotels.service";

/**
 * What tour and experience pages read of hotels (16 Dec 2026): the hotels their stays pick, by
 * slug. Cached ("use cache"), tagged `hotels`: every save, publish or unpublish expires it. A
 * draft comes with its name only (no photos or details), so the page shows it as its plain name;
 * a hotel that fails its check is left out (the stay's typed line shows instead).
 */
export async function stayHotels(slugs: readonly string[]): Promise<Record<string, PublicHotel>> {
  "use cache";
  cacheLife("hours");
  cacheTag(HOTELS_TAG);
  const wanted = [...new Set(slugs)].sort();
  if (!wanted.length) return {};
  const rows = await getDb().hotel.findMany({ where: { slug: { in: wanted } }, select: { slug: true, status: true, content: true } });
  const out: Record<string, PublicHotel> = {};
  for (const r of rows) {
    const parsed = hotelSchema.safeParse({ ...(r.content as object), slug: r.slug });
    if (!parsed.success) {
      // Saved data is checked on every save, so this means someone edited the database by hand.
      console.error(`[hotels] "${r.slug}" fails the hotel check and shows as its name only.`);
      continue;
    }
    const { slug, name, place, type, stars, image, images, description, facilities } = parsed.data;
    out[slug] =
      r.status === "published"
        ? { slug, name, place, type, ...(stars ? { stars } : {}), photos: [...(image ? [image] : []), ...images], description, facilities }
        : { slug, name, place, type, photos: [], description: "", facilities: [] };
  }
  return out;
}

/** Every hotel a set of stays picks, for `stayHotels`. */
export const hotelSlugsOf = (stays: readonly { hotels?: readonly string[] }[]) => stays.flatMap((s) => s.hotels ?? []);
