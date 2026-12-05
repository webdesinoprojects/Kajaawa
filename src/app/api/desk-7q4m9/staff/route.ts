import { requireRoleApi } from "@/features/auth/server/guards";
import { createStaff, listStaff } from "@/features/staff/server/staff.service";
import { apiCreated, apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** Admins only. GET: every admin user. */
export const GET = withErrorHandler(async (request: Request) => {
  const actor = await requireRoleApi(request, "admin");
  return apiSuccess(await listStaff(actor));
});

/**
 * Admins only. POST { name, email, role, permissions? }: adds a staff member with a
 * generated temporary password, returned ONCE in the reply. They must change it at
 * first login.
 */
export const POST = withErrorHandler(async (request: Request) => {
  const actor = await requireRoleApi(request, "admin");
  const result = await createStaff(actor, await readJsonBody(request));
  return apiCreated(result, "Staff member added. Share the temporary password with them; it won't be shown again.");
});
