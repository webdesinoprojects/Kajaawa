import { requirePermissionApi } from "@/features/auth/server/guards";
import { EXPERIENCE_STATUS_LIST } from "@/features/experiences/experiences-admin.schema";
import { createExperience, listExperiencesAdmin } from "@/features/experiences/server/experiences.service";
import { apiCreated, apiSuccess } from "@/server/utils/api-response";
import { parseListQuery } from "@/server/utils/list-query";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** GET ?status=published|draft|all&q=…&page=N: one page of experiences. Needs experiences:view. */
export const GET = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "experiences:view");
  const params = Object.fromEntries(new URL(request.url).searchParams);
  return apiSuccess(await listExperiencesAdmin(user, parseListQuery(params, EXPERIENCE_STATUS_LIST, "all")));
});

/** POST { experience }: adds a new experience as a draft. Needs experiences:edit. */
export const POST = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "experiences:edit");
  return apiCreated(await createExperience(user, await readJsonBody(request, 512 * 1024)), "Experience added as a draft.");
});
