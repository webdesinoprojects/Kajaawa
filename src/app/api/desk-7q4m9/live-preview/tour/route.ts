import { previewRoute } from "@/features/live-preview/server/preview-route";
import { checkTour } from "@/features/tours/tours-admin.schema";

/** POST { id, data }: a tour's unsaved data for its live preview. Needs tours:view. */
export const POST = previewRoute("tour", "tours:view", (raw) => {
  const c = checkTour(raw);
  return c.ok ? { ok: true, data: c.tour } : c;
});
