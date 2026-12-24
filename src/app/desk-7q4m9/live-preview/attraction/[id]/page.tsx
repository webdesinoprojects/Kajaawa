import type { Metadata } from "next";
import type { Attraction } from "@/content/attractions/schema";
import { requirePermission } from "@/features/auth/server/guards";
import { AttractionPage } from "@/features/attractions/attraction-page";
import { getDestinationForPreview } from "@/features/destinations/server/destinations.service";
import { PreviewEnded, PreviewFramePage } from "@/features/live-preview/components/preview-frame-page";
import { PreviewNote } from "@/features/live-preview/components/preview-note";
import { readPreview } from "@/features/live-preview/server/preview-store";

export const metadata: Metadata = { title: "Preview" };

type Props = { params: Promise<{ id: string }> };

/**
 * <ADMIN_BASE>/live-preview/attraction/:id/: an attraction's page drawn from the editor's unsaved
 * data, shown in the frame beside the attraction editor. Its destination (whose questions, cards
 * and other places show on the page) may be a draft. Only for the logged-in person who is editing.
 */
export default function AttractionLivePreviewPage({ params }: Props) {
  return (
    <PreviewFramePage>
      <Preview params={params} />
    </PreviewFramePage>
  );
}

async function Preview({ params }: Props) {
  const user = await requirePermission("destinations:view");
  const attraction = readPreview<Attraction>(user.id, "attraction", (await params).id);
  if (!attraction) return <PreviewEnded />;
  const destination = await getDestinationForPreview(attraction.destination);
  if (!destination) return <PreviewNote>Its destination doesn&apos;t exist any more. Pick another in Settings → Address &amp; destination.</PreviewNote>;
  return <AttractionPage destinationSlug={destination.slug} place={attraction.slug} preview={{ destination, attraction }} />;
}
