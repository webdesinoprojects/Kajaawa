import { toursIndexSchema } from "@/content/settings/schema";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import { previewRoute } from "@/features/live-preview/server/preview-route";

/** POST { id, data }: the /tours/ page's unsaved settings for its live preview. Needs home:view. */
export const POST = previewRoute("tours-page", "home:view", (raw) => {
  const parsed = toursIndexSchema.safeParse(raw);
  return parsed.success ? { ok: true, data: parsed.data } : { ok: false, fields: issueFields(parsed.error) };
});
