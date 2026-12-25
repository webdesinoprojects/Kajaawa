import type { Metadata } from "next";
import type { CabIndexPage } from "@/content/cabs/schema";
import { requirePermission } from "@/features/auth/server/guards";
import { CabPageView } from "@/features/cabs/components/cab-page-view";
import { PreviewEnded, PreviewFramePage } from "@/features/live-preview/components/preview-frame-page";
import { readPreview } from "@/features/live-preview/server/preview-store";

export const metadata: Metadata = { title: "Preview" };

type Props = { params: Promise<{ id: string }> };

/**
 * <ADMIN_BASE>/live-preview/cars-page/:id/: the /cars/ page drawn from the editor's unsaved data, shown
 * in the frame beside the editor.
 * Only for the logged-in person who is editing.
 */
export default function CarsPageLivePreviewPage({ params }: Props) {
  return (
    <PreviewFramePage>
      <Preview params={params} />
    </PreviewFramePage>
  );
}

async function Preview({ params }: Props) {
  const user = await requirePermission("cab_pages:view");
  const page = readPreview<CabIndexPage>(user.id, "cars-page", (await params).id);
  if (!page) return <PreviewEnded />;
  return <CabPageView page={page} slug={null} />;
}
