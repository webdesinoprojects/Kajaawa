import { requirePermissionApi } from "@/features/auth/server/guards";
import { getEnquiry, updateEnquiry } from "@/features/enquiry/server/enquiry.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** GET: one enquiry. Needs enquiries:view. */
export const GET = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "enquiries:view");
  return apiSuccess(await getEnquiry(user, (await params).id));
});

/** PATCH { status?, adminNote? }: change the status and/or private note. Needs enquiries:edit. */
export const PATCH = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "enquiries:edit");
  const enquiry = await updateEnquiry(user, (await params).id, await readJsonBody(request));
  return apiSuccess(enquiry, "Saved.");
});
