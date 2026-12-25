import { homeSchema } from "@/content/settings/schema";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import { previewRoute } from "@/features/live-preview/server/preview-route";

/** POST { id, data }: the home page's unsaved settings for its live preview. Needs home:view. */
export const POST = previewRoute("home", "home:view", (raw) => {
  const parsed = homeSchema.safeParse(raw);
  return parsed.success ? { ok: true, data: parsed.data } : { ok: false, fields: issueFields(parsed.error) };
});
