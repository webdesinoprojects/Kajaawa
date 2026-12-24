import type { Metadata } from "next";
import type { UnifiedTour } from "@/content/tours/unified-schema";
import { requirePermission } from "@/features/auth/server/guards";
import { PreviewEnded, PreviewFramePage } from "@/features/live-preview/components/preview-frame-page";
import { readPreview } from "@/features/live-preview/server/preview-store";
import { getPageRatings } from "@/features/reviews/server/reviews.service";
import { TourPageContent } from "@/features/tours/tour-page";

export const metadata: Metadata = { title: "Preview" };

type Props = { params: Promise<{ id: string }> };

/**
 * <ADMIN_BASE>/live-preview/tour/:id/: a tour's page drawn from the editor's unsaved data, shown
 * in the frame beside the tour editor. Only for the logged-in person who is editing; never
 * indexed (the admin layout and the proxy's header). Outside the admin frame on purpose.
 */
export default function TourLivePreviewPage({ params }: Props) {
  return (
    <PreviewFramePage>
      <Preview params={params} />
    </PreviewFramePage>
  );
}

async function Preview({ params }: Props) {
  const user = await requirePermission("tours:view");
  const tour = readPreview<UnifiedTour>(user.id, "tour", (await params).id);
  if (!tour) return <PreviewEnded />;
  // As getTour does for the real page: the stars are its shown reviews' average.
  const rating = (await getPageRatings())[`${tour.type}:${tour.slug}`] ?? { average: 0, count: 0 };
  // Rebuilt from the days on every save, so the preview does the same.
  const attractions = [...new Set(tour.packages.flatMap((p) => p.itinerary.flatMap((d) => d.attractions)))];
  return <TourPageContent tour={{ ...tour, attractions, rating: { ...rating, breakdown: [] } }} />;
}
