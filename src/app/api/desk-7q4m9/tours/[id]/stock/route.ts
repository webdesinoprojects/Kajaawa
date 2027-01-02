import { requirePermissionApi } from "@/features/auth/server/guards";
import { saveTourPlaces, tourPlacesView } from "@/features/tours/server/tour-stock.service";
import { refreshWebsite } from "@/features/tours/server/tours.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** GET ?from=YYYY-MM-DD: two weeks of each package's places (total, booked). Needs tours:view. */
export const GET = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "tours:view");
  return apiSuccess(await tourPlacesView(user, (await params).id, new URL(request.url).searchParams.get("from")));
});

/** PUT { do: "fill" | "day" | "clear", … }: adult and child places of packages by date. Needs tours:edit (or edit_own, for their own). */
export const PUT = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "tours:edit_own");
  const reply = await saveTourPlaces(user, (await params).id, await readJsonBody(request));
  // The page says "Book now" or "Send query" by the dates filled in.
  if (reply.saved) refreshWebsite();
  return apiSuccess(reply);
});
