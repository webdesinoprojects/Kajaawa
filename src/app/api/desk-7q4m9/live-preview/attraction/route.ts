import { checkAttraction } from "@/features/attractions/attractions-admin.schema";
import { previewRoute } from "@/features/live-preview/server/preview-route";

/** POST { id, data }: an attraction's unsaved data for its live preview. Needs the right to view attractions. */
export const POST = previewRoute("attraction", "destinations:view", (raw) => {
  const c = checkAttraction(raw);
  return c.ok ? { ok: true, data: c.attraction } : c;
});
