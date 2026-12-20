import { connection } from "next/server";
import { packageStockOn } from "@/features/cab-booking/server/cab-stock.service";
import { ApiError } from "@/server/utils/api-error";
import { apiSuccess } from "@/server/utils/api-response";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/**
 * GET /api/taxi-packages/<slug>/stock/?date=YYYY-MM-DD: free cabs of each type for the package
 * starting that day, as { cabs: { <cab key>: n } }, n capped at 4 ("plenty"). Read by the
 * package's booking window to show "Only N left" / "Sold out" (Cab inventory, 20 Dec 2026).
 * Public: it shows no more than the window does. Never cached (bookings change every minute).
 */
export const GET = withErrorHandler(async (request: Request, { params }: { params: Promise<{ slug: string }> }) => {
  await connection();
  const date = new URL(request.url).searchParams.get("date") ?? "";
  const cabs = await packageStockOn((await params).slug, date);
  if (!cabs) throw ApiError.notFound("No such package or date.");
  return apiSuccess({ cabs });
});
