import { checkHotel } from "@/features/hotels/hotels-admin.schema";
import { previewRoute } from "@/features/live-preview/server/preview-route";

/** POST { id, data }: a hotel's unsaved data for its live preview. Needs tours:view, as the hotels list. */
export const POST = previewRoute("hotel", "tours:view", (raw) => {
  const c = checkHotel(raw);
  return c.ok ? { ok: true, data: c.hotel } : c;
});
