import { requirePermissionApi } from "@/features/auth/server/guards";
import { getCabEnquiry, updateCabEnquiry } from "@/features/cabs/server/cabs.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** GET: one cab enquiry. Needs cab_enquiries:view. */
export const GET = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "cab_enquiries:view");
  return apiSuccess(await getCabEnquiry(user, (await params).id));
});

/** PATCH { status?, adminNote? }: change the status and/or private note. Needs cab_enquiries:edit. */
export const PATCH = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "cab_enquiries:edit");
  const enquiry = await updateCabEnquiry(user, (await params).id, await readJsonBody(request));
  return apiSuccess(enquiry, "Saved.");
});
