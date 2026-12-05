import { logout } from "@/features/auth/server/auth.service";
import { assertSameOrigin } from "@/features/auth/server/guards";
import { apiSuccess } from "@/server/utils/api-response";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** Admin logout: ends this browser's session and clears the cookie. Works even when not logged in. */
export const POST = withErrorHandler(async (request: Request) => {
  assertSameOrigin(request);
  await logout();
  return apiSuccess(undefined, "Logged out.");
});
