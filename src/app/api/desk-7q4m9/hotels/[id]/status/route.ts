import { requirePermissionApi } from "@/features/auth/server/guards";
import { setHotelStatus } from "@/features/hotels/server/hotels.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** PATCH { status: "published" | "draft" }: shows it on tour pages as a card, or as its name only. Needs tours:edit (or edit_own, for their own). */
export const PATCH = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "tours:edit_own");
  const saved = await setHotelStatus(user, (await params).id, await readJsonBody(request));
  return apiSuccess(saved, saved.status === "published" ? "Published." : "Unpublished.");
});
