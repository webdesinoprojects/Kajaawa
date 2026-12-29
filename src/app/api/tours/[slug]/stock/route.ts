import { connection } from "next/server";
import { packageStock } from "@/features/tours/server/tour-stock.service";
import { apiSuccess } from "@/server/utils/api-response";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/**
 * GET /api/tours/<slug>/stock/?package=<id>: what a package's inventory item has free on each date
 * (`PublicStock`), or null when it has no limit. Read by the booking form for "Only N left" and
 * sold-out dates; the booking itself checks again. Public and never cached.
 */
export const GET = withErrorHandler(async (request: Request, { params }: { params: Promise<{ slug: string }> }) => {
  await connection();
  return apiSuccess(await packageStock((await params).slug, new URL(request.url).searchParams.get("package") ?? ""));
});
