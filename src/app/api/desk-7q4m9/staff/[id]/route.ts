import { requireRoleApi } from "@/features/auth/server/guards";
import { getStaff, updateStaff } from "@/features/staff/server/staff.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** Admins only. GET: one staff member. */
export const GET = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const actor = await requireRoleApi(request, "admin");
  return apiSuccess(await getStaff(actor, (await params).id));
});

/**
 * Admins only. PATCH { name?, role?, permissions?, active? }: changes a staff member.
 * Deactivating logs them out everywhere. See the safety rules in staff.service.ts.
 */
export const PATCH = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const actor = await requireRoleApi(request, "admin");
  const staff = await updateStaff(actor, (await params).id, await readJsonBody(request));
  return apiSuccess(staff, "Saved.");
});
