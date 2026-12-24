import "server-only";
import { requirePermissionApi } from "@/features/auth/server/guards";
import type { Permission } from "@/server/auth/permissions";
import { ApiError } from "@/server/utils/api-error";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";
import type { PreviewKind } from "../live-preview";
import { PREVIEW_ID, putPreview } from "./preview-store";

/**
 * POST { id, data }: keeps a record's unsaved data for its live preview (in memory, for this
 * person only). Nothing is saved and the website doesn't change. 422 when it couldn't be shown as
 * it is (`check`, the same as a save's). Needs the right to view that kind of record.
 */
export function previewRoute<T>(kind: PreviewKind, permission: Permission, check: (raw: unknown) => { ok: true; data: T } | { ok: false; fields: Record<string, string> }) {
  return withErrorHandler(async (request: Request) => {
    const user = await requirePermissionApi(request, permission);
    const body = (await readJsonBody(request, 1024 * 1024)) as { id?: unknown; data?: unknown } | null;
    const id = typeof body?.id === "string" ? body.id : "";
    if (!PREVIEW_ID.test(id)) throw ApiError.validation({ id: "Bad preview id." });
    const checked = check(body?.data);
    if (!checked.ok) throw ApiError.validation(checked.fields);
    putPreview(user.id, kind, id, checked.data);
    return apiSuccess(undefined, "Preview ready.");
  });
}
