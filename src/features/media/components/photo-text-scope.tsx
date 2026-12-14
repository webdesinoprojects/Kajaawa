import { PhotoTextProvider } from "@/ui/photo-text";
import { photoTextFor } from "../server/photo-text";

/**
 * Wraps a page (or a part of one) so its photos use their Gallery description and title
 * wherever the page left its own description empty. `data`: everything the page shows
 * (the tour, its related cards…): the photos in it are found by their addresses.
 */
export async function PhotoTextScope({ data, children }: { data: unknown; children: React.ReactNode }) {
  return <PhotoTextProvider value={await photoTextFor(data)}>{children}</PhotoTextProvider>;
}
