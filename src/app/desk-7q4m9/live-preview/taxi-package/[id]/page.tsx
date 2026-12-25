import type { Metadata } from "next";
import type { TaxiPackage } from "@/content/cab-booking/schema";
import { requirePermission } from "@/features/auth/server/guards";
import { TaxiPackagePage } from "@/features/cab-booking/package-page";
import { PreviewEnded, PreviewFramePage } from "@/features/live-preview/components/preview-frame-page";
import { previewOverrides } from "@/features/live-preview/server/preview-override";
import { readPreview } from "@/features/live-preview/server/preview-store";

export const metadata: Metadata = { title: "Preview" };

type Props = { params: Promise<{ id: string }> };

/**
 * <ADMIN_BASE>/live-preview/taxi-package/:id/: a taxi package's page drawn from the editor's
 * unsaved data, shown in the frame beside the editor.
 * Only for the logged-in person who is editing.
 */
export default function TaxiPackageLivePreviewPage({ params }: Props) {
  return (
    <PreviewFramePage>
      <Preview params={params} />
    </PreviewFramePage>
  );
}

async function Preview({ params }: Props) {
  const user = await requirePermission("cab_fares:view");
  const taxiPackage = readPreview<TaxiPackage>(user.id, "taxi-package", (await params).id);
  if (!taxiPackage) return <PreviewEnded />;
  // The page reads the price list; for this request it has the unsaved package in it.
  previewOverrides().taxiPackage = taxiPackage;
  return <TaxiPackagePage slug={taxiPackage.slug} />;
}
