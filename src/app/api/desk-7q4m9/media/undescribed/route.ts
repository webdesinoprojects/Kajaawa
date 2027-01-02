import { z } from "zod";
import { requireUserApi } from "@/features/auth/server/guards";
import { photoTextFor } from "@/features/media/server/photo-text";
import { apiSuccess } from "@/server/utils/api-response";
import { ApiError } from "@/server/utils/api-error";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

const bodySchema = z.object({ urls: z.array(z.string().max(500)).max(2000) });

/** POST { urls }: which of these photos have no description in the Gallery, for the forms' "Still missing" list. Any staff. */
export const POST = withErrorHandler(async (request: Request) => {
  await requireUserApi(request);
  const body = bodySchema.safeParse(await readJsonBody(request, 1024 * 1024));
  if (!body.success) throw ApiError.validation({ urls: "Send a list of photo addresses." });
  const text = await photoTextFor(body.data.urls);
  return apiSuccess({ undescribed: body.data.urls.filter((u) => !text[u]?.alt.trim()) });
});
