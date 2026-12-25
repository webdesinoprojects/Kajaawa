import { bookingBoxSchema } from "@/features/cab-booking/cab-fares-admin.schema";
import { checkCabPage, issueFields } from "@/features/cabs/cab-pages-admin.schema";
import { previewRoute } from "@/features/live-preview/server/preview-route";

/** POST { id, data }: a cab page's unsaved data, with how its search form opens, for its live preview. Needs cab_pages:view. */
export const POST = previewRoute("cab-page", "cab_pages:view", (raw) => {
  const page = checkCabPage(raw);
  if (!page.ok) return page;
  const box = bookingBoxSchema.safeParse((raw as { bookingBox?: unknown }).bookingBox ?? null);
  if (!box.success) return { ok: false, fields: Object.fromEntries(Object.entries(issueFields(box.error)).map(([k, v]) => [`bookingBox.${k}`, v])) };
  return { ok: true, data: { page: page.value, box: box.data } };
});
