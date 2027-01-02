import type { Metadata } from "next";
import type { DestinationIndexSettings } from "@/content/settings/schema";
import { requirePermission } from "@/features/auth/server/guards";
import { PreviewEnded, PreviewFramePage } from "@/features/live-preview/components/preview-frame-page";
import { previewOverrides } from "@/features/live-preview/server/preview-override";
import { readPreview } from "@/features/live-preview/server/preview-store";
import { AttractionArchiveView } from "@/features/attractions/attraction-archive-view";

export const metadata: Metadata = { title: "Preview" };

type Props = { params: Promise<{ id: string }> };

/**
 * <ADMIN_BASE>/live-preview/attractions-page/:id/: the /attractions/ page drawn from the editor's unsaved settings,
 * shown in the frame beside the editor.
 * Only for the logged-in person who is editing.
 */
export default function AttractionsPageLivePreviewPage({ params }: Props) {
  return (
    <PreviewFramePage>
      <Preview params={params} />
    </PreviewFramePage>
  );
}

async function Preview({ params }: Props) {
  const user = await requirePermission("home:view");
  const settings = readPreview<DestinationIndexSettings>(user.id, "attractions-page", (await params).id);
  if (!settings) return <PreviewEnded />;
  previewOverrides().attractionsIndex = settings;
  return <AttractionArchiveView />;
}
