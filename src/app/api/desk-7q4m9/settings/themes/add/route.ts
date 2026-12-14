import { requireUserApi } from "@/features/auth/server/guards";
import { addTheme } from "@/features/settings/server/settings-admin.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/**
 * POST { name }: adds one theme from a tour's or experience's editor and returns it with
 * the whole list. Anyone who can edit tours or experiences (checked in addTheme).
 */
export const POST = withErrorHandler(async (request: Request) => {
  const user = await requireUserApi(request);
  return apiSuccess(await addTheme(user, await readJsonBody(request, 4 * 1024)), "Theme added.");
});
