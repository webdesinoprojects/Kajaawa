import type { Metadata } from "next";
import type { Page } from "@/content/pages/schema";
import { requirePermission } from "@/features/auth/server/guards";
import { PreviewEnded, PreviewFramePage } from "@/features/live-preview/components/preview-frame-page";
import { readPreview } from "@/features/live-preview/server/preview-store";
import { PageView } from "@/features/pages/components/page-view";

export const metadata: Metadata = { title: "Preview" };

type Props = { params: Promise<{ id: string }> };

/**
 * <ADMIN_BASE>/live-preview/page/:id/: a page (company and legal pages too) drawn from the editor's
 * unsaved data, shown in the frame beside the editor.
 * Only for the logged-in person who is editing.
 */
export default function PageLivePreviewPage({ params }: Props) {
  return (
    <PreviewFramePage>
      <Preview params={params} />
    </PreviewFramePage>
  );
}

async function Preview({ params }: Props) {
  const user = await requirePermission("pages:view");
  const page = readPreview<Page>(user.id, "page", (await params).id);
  if (!page) return <PreviewEnded />;
  return <PageView page={page} />;
}
