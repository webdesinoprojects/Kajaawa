import type { Metadata } from "next";
import type { BlogPost } from "@/content/blog/schema";
import { requirePermission } from "@/features/auth/server/guards";
import { BlogPostView } from "@/features/blog/components/post-view";
import { PreviewEnded, PreviewFramePage } from "@/features/live-preview/components/preview-frame-page";
import { readPreview } from "@/features/live-preview/server/preview-store";

export const metadata: Metadata = { title: "Preview" };

type Props = { params: Promise<{ id: string }> };

/**
 * <ADMIN_BASE>/live-preview/blog/:id/: a blog post drawn from the editor's unsaved data, shown in the
 * frame beside the editor.
 * Only for the logged-in person who is editing.
 */
export default function BlogLivePreviewPage({ params }: Props) {
  return (
    <PreviewFramePage>
      <Preview params={params} />
    </PreviewFramePage>
  );
}

async function Preview({ params }: Props) {
  const user = await requirePermission("blog:view");
  const post = readPreview<BlogPost>(user.id, "blog", (await params).id);
  if (!post) return <PreviewEnded />;
  return <BlogPostView post={post} />;
}
