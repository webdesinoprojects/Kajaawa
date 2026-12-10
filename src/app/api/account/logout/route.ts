import { logoutCustomer } from "@/features/account/server/account.service";
import { assertSameOrigin } from "@/features/auth/server/guards";
import { apiSuccess } from "@/server/utils/api-response";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** POST: logs this browser out (deletes its session, clears the cookie). Always succeeds. */
export const POST = withErrorHandler(async (request: Request) => {
  assertSameOrigin(request);
  await logoutCustomer();
  return apiSuccess(undefined, "You're logged out.");
});
