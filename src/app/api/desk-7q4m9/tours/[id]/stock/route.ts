import { requirePermissionApi } from "@/features/auth/server/guards";
import { saveTourStock, tourStockView } from "@/features/tours/server/tour-stock.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** GET ?from=YYYY-MM-DD: two weeks of the tour's inventory (total, booked, free). Needs tours:view. */
export const GET = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "tours:view");
  return apiSuccess(await tourStockView(user, (await params).id, new URL(request.url).searchParams.get("from")));
});

/** PUT { item, from, to, count?, offline? }: an item's numbers on some dates. Needs tours:edit (or edit_own, for their own). */
export const PUT = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "tours:edit_own");
  await saveTourStock(user, (await params).id, await readJsonBody(request));
  return apiSuccess(null, "Saved.");
});
