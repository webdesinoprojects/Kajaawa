import { requirePermissionApi } from "@/features/auth/server/guards";
import { setExperienceStatus } from "@/features/experiences/server/experiences.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** PATCH { status: "published" | "draft" }: shows or hides it on the website. Needs experiences:edit. */
export const PATCH = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "experiences:edit");
  const saved = await setExperienceStatus(user, (await params).id, await readJsonBody(request));
  return apiSuccess(saved, saved.status === "published" ? "Published." : "Unpublished.");
});
