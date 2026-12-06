import { connection } from "next/server";
import { listLiveDestinations } from "@/features/destinations/server/destinations.service";
import { listLiveExperienceSlugs } from "@/features/experiences/server/experiences.service";
import { listLiveTourSlugs } from "@/features/tours/server/tours.service";

/**
 * GET /api/content/live-slugs/: which content pages exist right now (slugs of
 * published records). Read only by src/proxy.ts (via server/content/live-slugs.ts),
 * which can't use the database itself, to answer unknown URLs with a real 404.
 * Public on purpose: it lists pages that are public anyway.
 *
 * The lists are cached ("use cache", tagged), and admin saves expire them, so
 * this is cheap and always current.
 */
export async function GET(): Promise<Response> {
  // Always answer at request time; never frozen into the build.
  await connection();
  const [tours, experiences, live] = await Promise.all([listLiveTourSlugs(), listLiveExperienceSlugs(), listLiveDestinations()]);
  const destinations = live.map((d) => d.slug);
  // Attractions as "<destination>/<attraction>", the way their URLs pair them.
  const attractions = live.flatMap((d) => d.attractions.map((a) => `${d.slug}/${a}`));
  return Response.json({ tours, experiences, destinations, attractions }, { headers: { "Cache-Control": "no-store" } });
}
