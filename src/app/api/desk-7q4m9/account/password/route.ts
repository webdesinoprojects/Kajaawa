import { ADMIN_PATHS } from "@/config/admin";
import { changeOwnPassword } from "@/features/auth/server/auth.service";
import { requireUserApi } from "@/features/auth/server/guards";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/**
 * Change your own password. Body: { currentPassword, newPassword, confirmPassword }.
 * Open to users who must change their password first (that is what it's for).
 * Logs out the user's other browsers; this one stays logged in.
 */
export const POST = withErrorHandler(async (request: Request) => {
  const user = await requireUserApi(request, { allowPasswordChange: true });
  const body = await readJsonBody(request);
  const { otherSessionsEnded } = await changeOwnPassword(user, body);

  return apiSuccess({ otherSessionsEnded, wasRequired: user.mustChangePassword, redirectTo: ADMIN_PATHS.home }, "Password changed.");
});
