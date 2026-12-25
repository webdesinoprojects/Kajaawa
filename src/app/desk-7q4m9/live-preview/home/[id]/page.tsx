import type { Metadata } from "next";
import type { HomeSettings } from "@/content/settings/schema";
import { requirePermission } from "@/features/auth/server/guards";
import { HomePage } from "@/features/home/home-page";
import { PreviewEnded, PreviewFramePage } from "@/features/live-preview/components/preview-frame-page";
import { previewOverrides } from "@/features/live-preview/server/preview-override";
import { readPreview } from "@/features/live-preview/server/preview-store";

export const metadata: Metadata = { title: "Preview" };

type Props = { params: Promise<{ id: string }> };

/**
 * <ADMIN_BASE>/live-preview/home/:id/: the home page drawn from the editor's unsaved settings, shown in
 * the frame beside the editor.
 * Only for the logged-in person who is editing.
 */
export default function HomeLivePreviewPage({ params }: Props) {
  return (
    <PreviewFramePage>
      <Preview params={params} />
    </PreviewFramePage>
  );
}

async function Preview({ params }: Props) {
  const user = await requirePermission("home:view");
  const home = readPreview<HomeSettings>(user.id, "home", (await params).id);
  if (!home) return <PreviewEnded />;
  // Each part of the page reads the settings itself; for this request they are the unsaved ones.
  previewOverrides().home = home;
  return <HomePage />;
}
