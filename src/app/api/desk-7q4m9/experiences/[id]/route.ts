import { requirePermissionApi } from "@/features/auth/server/guards";
import { getExperienceAdmin, saveExperience } from "@/features/experiences/server/experiences.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** GET: one experience (drafts too), with the `version` to send back on save. Needs experiences:view. */
export const GET = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "experiences:view");
  return apiSuccess(await getExperienceAdmin(user, (await params).id));
});

/** PUT { experience, version }: saves the whole experience. 409 if someone saved in between. Needs experiences:edit. */
export const PUT = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "experiences:edit");
  const saved = await saveExperience(user, (await params).id, await readJsonBody(request, 512 * 1024));
  return apiSuccess(saved, "Saved.");
});
