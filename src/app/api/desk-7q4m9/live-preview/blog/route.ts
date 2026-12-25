import { checkPost } from "@/features/blog/blog-admin.schema";
import { previewRoute } from "@/features/live-preview/server/preview-route";

/** POST { id, data }: a blog post's unsaved data for its live preview. Needs blog:view. */
export const POST = previewRoute("blog", "blog:view", (raw) => {
  const c = checkPost(raw);
  return c.ok ? { ok: true, data: c.post } : c;
});
