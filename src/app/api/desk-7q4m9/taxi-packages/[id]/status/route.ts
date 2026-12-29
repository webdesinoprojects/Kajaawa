import { requirePermissionApi } from "@/features/auth/server/guards";
import { setTaxiPackageStatus } from "@/features/cab-booking/server/taxi-packages-admin.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** PATCH { status: "published" | "draft" }: shows or hides it on the website. Needs cab_fares:edit (or edit_own, for their own). */
export const PATCH = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "cab_fares:edit_own");
  const saved = await setTaxiPackageStatus(user, (await params).id, await readJsonBody(request));
  return apiSuccess(saved, saved.status === "published" ? "Published." : "Unpublished.");
});
