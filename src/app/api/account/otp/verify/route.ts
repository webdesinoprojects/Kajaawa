import { verifyLoginCode } from "@/features/account/server/account.service";
import { assertSameOrigin } from "@/features/auth/server/guards";
import { apiSuccess } from "@/server/utils/api-response";
import { getClientIp, readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/**
 * POST { email, code }: checks the code and logs this browser in for 30 days (sets the
 * customer cookie). Makes the account the first time. 422 with `fields.code` for a wrong,
 * expired or used-up code.
 */
export const POST = withErrorHandler(async (request: Request) => {
  assertSameOrigin(request);
  const body = await readJsonBody(request, 1024);
  const result = await verifyLoginCode(body, { ip: getClientIp(request), userAgent: request.headers.get("user-agent") });
  return apiSuccess(result, "You're logged in.");
});
