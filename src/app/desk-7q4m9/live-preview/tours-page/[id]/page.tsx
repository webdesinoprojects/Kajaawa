import type { Metadata } from "next";
import type { ToursIndexSettings } from "@/content/settings/schema";
import { requirePermission } from "@/features/auth/server/guards";
import { PreviewEnded, PreviewFramePage } from "@/features/live-preview/components/preview-frame-page";
import { previewOverrides } from "@/features/live-preview/server/preview-override";
import { readPreview } from "@/features/live-preview/server/preview-store";
import { TourArchiveView } from "@/features/tours/components/tour-archive-view";

export const metadata: Metadata = { title: "Preview" };

type Props = { params: Promise<{ id: string }> };

/**
 * <ADMIN_BASE>/live-preview/tours-page/:id/: the /tours/ page drawn from the editor's unsaved settings,
 * shown in the frame beside the editor.
 * Only for the logged-in person who is editing.
 */
export default function ToursPageLivePreviewPage({ params }: Props) {
  return (
    <PreviewFramePage>
      <Preview params={params} />
    </PreviewFramePage>
  );
}

async function Preview({ params }: Props) {
  const user = await requirePermission("home:view");
  const settings = readPreview<ToursIndexSettings>(user.id, "tours-page", (await params).id);
  if (!settings) return <PreviewEnded />;
  previewOverrides().toursIndex = settings;
  return <TourArchiveView />;
}
