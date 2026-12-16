import { requireUserApi } from "@/features/auth/server/guards";
import { addTheme } from "@/features/settings/server/settings-admin.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/**
 * POST { kind: "tours" | "experiences" | "attractions", name }: adds one theme to that list
 * from an editor and returns it with the whole list. Anyone who can edit what that list is for (checked in addTheme).
 */
export const POST = withErrorHandler(async (request: Request) => {
  const user = await requireUserApi(request);
  return apiSuccess(await addTheme(user, await readJsonBody(request, 4 * 1024)), "Theme added.");
});
