import { checkDestination } from "@/features/destinations/destinations-admin.schema";
import { previewRoute } from "@/features/live-preview/server/preview-route";

/** POST { id, data }: a destination's unsaved data for its live preview. Needs destinations:view. */
export const POST = previewRoute("destination", "destinations:view", (raw) => {
  const c = checkDestination(raw);
  return c.ok ? { ok: true, data: c.destination } : c;
});
