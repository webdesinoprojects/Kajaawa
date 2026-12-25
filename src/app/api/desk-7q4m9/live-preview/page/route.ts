import { checkPage } from "@/features/pages/pages-admin.schema";
import { previewRoute } from "@/features/live-preview/server/preview-route";

/** POST { id, data }: a page's unsaved data (company and legal pages too) for its live preview. Needs pages:view. */
export const POST = previewRoute("page", "pages:view", (raw) => {
  // The layout follows the kind of page, as on every save.
  const page = raw && typeof raw === "object" ? { ...raw, layout: (raw as { category?: unknown }).category === "taxi" ? "taxi" : "standard" } : raw;
  const c = checkPage(page);
  return c.ok ? { ok: true, data: c.value } : c;
});
