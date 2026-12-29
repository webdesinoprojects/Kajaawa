import { requirePermissionApi } from "@/features/auth/server/guards";
import { createTaxiPackage, listTaxiPackages } from "@/features/cab-booking/server/taxi-packages-admin.service";
import { apiCreated, apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** GET: every taxi package, drafts too. Needs cab_fares:view. */
export const GET = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "cab_fares:view");
  return apiSuccess(await listTaxiPackages(user));
});

/** POST { package: { slug, … } }: adds a package as a draft. Needs cab_fares:edit (or edit_own, for their own). */
export const POST = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "cab_fares:edit_own");
  return apiCreated(await createTaxiPackage(user, await readJsonBody(request, 256 * 1024)), "Taxi package added as a draft.");
});
