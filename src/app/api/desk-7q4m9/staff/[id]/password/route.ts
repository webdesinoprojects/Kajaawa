import { requireRoleApi } from "@/features/auth/server/guards";
import { resetStaffPassword } from "@/features/staff/server/staff.service";
import { apiSuccess } from "@/server/utils/api-response";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Admins only. POST (no body): sets a new generated temporary password, returned
 * ONCE in the reply, and logs the person out everywhere. They must change it at
 * next login.
 */
export const POST = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const actor = await requireRoleApi(request, "admin");
  const result = await resetStaffPassword(actor, (await params).id);
  return apiSuccess(result, "Password reset. Share the temporary password with them; it won't be shown again.");
});
