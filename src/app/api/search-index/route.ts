import { connection } from "next/server";
import { getSearchIndex } from "@/features/search/server/search-index";

/**
 * The site search's list of pages; the search drawer loads it on first open.
 * Built from the database and cached on the server (see `getSearchIndex`), and by the browser for an hour.
 */
export async function GET() {
  await connection();
  return Response.json(await getSearchIndex(), {
    headers: { "cache-control": "public, max-age=3600" },
  });
}
