import { connection } from "next/server";
import { buildSearchIndex } from "@/features/search/server/search-index";

/**
 * The site search's list of pages; the search drawer loads it on first open.
 * Built per request (experiences come from the database), cached by the browser for an hour.
 */
export async function GET() {
  await connection();
  return Response.json(await buildSearchIndex(), {
    headers: { "cache-control": "public, max-age=3600" },
  });
}
