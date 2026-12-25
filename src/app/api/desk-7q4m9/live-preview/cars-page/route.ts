import { checkCabIndex } from "@/features/cabs/cab-pages-admin.schema";
import { previewRoute } from "@/features/live-preview/server/preview-route";

/** POST { id, data }: the /cars/ page's unsaved data for its live preview. Needs cab_pages:view. */
export const POST = previewRoute("cars-page", "cab_pages:view", (raw) => {
  const c = checkCabIndex(raw);
  return c.ok ? { ok: true, data: c.value } : c;
});
