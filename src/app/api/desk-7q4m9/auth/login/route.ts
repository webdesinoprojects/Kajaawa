import { login } from "@/features/auth/server/auth.service";
import { ADMIN_PATHS, assertSameOrigin } from "@/features/auth/server/guards";
import { apiSuccess } from "@/server/utils/api-response";
import { getClientIp, readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/**
 * Admin login. Body: { email, password }. Sets the session cookie.
 * Replies with where to go next: the account page if the password must be changed first.
 */
export const POST = withErrorHandler(async (request: Request) => {
  assertSameOrigin(request);
  const body = await readJsonBody(request);
  const { user } = await login(body, { ip: getClientIp(request), userAgent: request.headers.get("user-agent") });

  return apiSuccess(
    {
      name: user.name,
      mustChangePassword: user.mustChangePassword,
      redirectTo: user.mustChangePassword ? ADMIN_PATHS.account : ADMIN_PATHS.home,
    },
    "Logged in.",
  );
});
