import { sendLoginCode } from "@/features/account/server/account.service";
import { assertSameOrigin } from "@/features/auth/server/guards";
import { apiSuccess } from "@/server/utils/api-response";
import { getClientIp, readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/**
 * POST { email }: emails a 6-digit login code. 429 when asked again within a minute or
 * more than 5 times an hour; 503 when the email couldn't be sent.
 */
export const POST = withErrorHandler(async (request: Request) => {
  assertSameOrigin(request);
  const body = await readJsonBody(request, 1024);
  const sent = await sendLoginCode(body, { ip: getClientIp(request), userAgent: request.headers.get("user-agent") });
  return apiSuccess(sent, "We've emailed you a code.");
});
