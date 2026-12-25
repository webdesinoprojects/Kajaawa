import type { Metadata } from "next";
import type { CabPage } from "@/content/cabs/schema";
import { requirePermission } from "@/features/auth/server/guards";
import { CabPageView } from "@/features/cabs/components/cab-page-view";
import { PreviewEnded, PreviewFramePage } from "@/features/live-preview/components/preview-frame-page";
import { previewOverrides } from "@/features/live-preview/server/preview-override";
import { readPreview } from "@/features/live-preview/server/preview-store";

export const metadata: Metadata = { title: "Preview" };

type Props = { params: Promise<{ id: string }> };

/**
 * <ADMIN_BASE>/live-preview/cab-page/:id/: a cab page drawn from the editor's unsaved data, with its
 * search form opening as chosen there, shown in the frame beside the editor.
 * Only for the logged-in person who is editing.
 */
export default function CabPageLivePreviewPage({ params }: Props) {
  return (
    <PreviewFramePage>
      <Preview params={params} />
    </PreviewFramePage>
  );
}

async function Preview({ params }: Props) {
  const user = await requirePermission("cab_pages:view");
  const unsaved = readPreview<{ page: CabPage; box: unknown }>(user.id, "cab-page", (await params).id);
  if (!unsaved) return <PreviewEnded />;
  const { page, box } = unsaved;
  previewOverrides().cabBox = { slug: page.slug, box };
  return <CabPageView page={page} slug={page.slug} destinations={page.destinations} locations={page.locations} />;
}
