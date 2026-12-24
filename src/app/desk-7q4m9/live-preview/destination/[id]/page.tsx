import type { Metadata } from "next";
import { placesThemeSegment } from "@/content/destinations/slugs";
import type { DestinationData } from "@/content/destinations/schema";
import { requirePermission } from "@/features/auth/server/guards";
import { DestinationAttractionsContent } from "@/features/destinations/pages/attractions-page";
import { DestinationCabsContent } from "@/features/destinations/pages/cabs-page";
import { DestinationMainContent } from "@/features/destinations/pages/main-page";
import { DestinationThingsContent } from "@/features/destinations/pages/things-page";
import { DestinationToursContent } from "@/features/destinations/pages/tours-page";
import { drawDestination } from "@/features/destinations/server/destinations.service";
import { PlacesThemePage } from "@/features/destinations/theme-pages/places-theme-page";
import { ThingsThemePage } from "@/features/destinations/theme-pages/things-theme-page";
import { TourThemePage } from "@/features/destinations/theme-pages/tour-theme-page";
import { PreviewEnded, PreviewFramePage } from "@/features/live-preview/components/preview-frame-page";
import { readPreview } from "@/features/live-preview/server/preview-store";

export const metadata: Metadata = { title: "Preview" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ page?: string | string[] }> };

/**
 * <ADMIN_BASE>/live-preview/destination/:id/?page=…: a destination's pages drawn from the editor's
 * unsaved data, shown in the frame beside the destination editor. `page`: main (or none), tours,
 * things, attractions, cabs, or a theme page as "theme-tours:family", "theme-things:adventure",
 * "theme-places:waterfalls". Only for the logged-in person who is editing; never indexed.
 */
export default function DestinationLivePreviewPage(props: Props) {
  return (
    <PreviewFramePage>
      <Preview {...props} />
    </PreviewFramePage>
  );
}

async function Preview({ params, searchParams }: Props) {
  const user = await requirePermission("destinations:view");
  const data = readPreview<DestinationData>(user.id, "destination", (await params).id);
  if (!data) return <PreviewEnded />;
  const asked = (await searchParams).page;
  const [page, theme = ""] = (typeof asked === "string" ? asked : "").split(":") as [string, string?];
  const destination = await drawDestination(data);

  switch (page) {
    case "tours":
      return <DestinationToursContent destination={destination} />;
    case "things":
      return <DestinationThingsContent destination={destination} />;
    case "attractions":
      return <DestinationAttractionsContent destination={destination} />;
    case "cabs":
      return <DestinationCabsContent destination={destination} />;
    case "theme-tours":
      return <TourThemePage slug={destination.slug} themeId={theme} preview={destination} />;
    case "theme-things":
      return <ThingsThemePage slug={destination.slug} themeId={theme} preview={destination} />;
    case "theme-places":
      return <PlacesThemePage slug={destination.slug} segment={placesThemeSegment(theme)} preview={destination} />;
    default:
      return <DestinationMainContent destination={destination} />;
  }
}
