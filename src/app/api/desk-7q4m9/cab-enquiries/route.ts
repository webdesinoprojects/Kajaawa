import { requirePermissionApi } from "@/features/auth/server/guards";
import { listCabEnquiries } from "@/features/cabs/server/cabs.service";
import { ENQUIRY_STATUS_LIST } from "@/features/enquiry/enquiry-admin.schema";
import { apiSuccess } from "@/server/utils/api-response";
import { parseListQuery } from "@/server/utils/list-query";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** GET ?status=new|contacted|closed|all&q=…&page=N: one page of cab enquiries. Needs cab_enquiries:view. */
export const GET = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "cab_enquiries:view");
  const params = Object.fromEntries(new URL(request.url).searchParams);
  return apiSuccess(await listCabEnquiries(user, parseListQuery(params, ENQUIRY_STATUS_LIST, "all")));
});
