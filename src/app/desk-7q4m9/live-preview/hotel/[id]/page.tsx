import type { Metadata } from "next";
import type { Hotel } from "@/content/hotels/schema";
import { requirePermission } from "@/features/auth/server/guards";
import { StayList } from "@/features/hotels/components/stay-list";
import { publicHotel } from "@/features/hotels/hotel-card.types";
import { PreviewEnded, PreviewFramePage } from "@/features/live-preview/components/preview-frame-page";
import { readPreview } from "@/features/live-preview/server/preview-store";

export const metadata: Metadata = { title: "Preview" };

type Props = { params: Promise<{ id: string }> };

/**
 * <ADMIN_BASE>/live-preview/hotel/:id/: a hotel as a tour's Stays show it (it has no page of its own):
 * its card, which opens its pop-up. Drawn from the editor's unsaved data.
 * Only for the logged-in person who is editing.
 */
export default function HotelLivePreviewPage({ params }: Props) {
  return (
    <PreviewFramePage>
      <Preview params={params} />
    </PreviewFramePage>
  );
}

async function Preview({ params }: Props) {
  const user = await requirePermission("tours:view");
  const hotel = readPreview<Hotel>(user.id, "hotel", (await params).id);
  if (!hotel) return <PreviewEnded />;
  return (
    <main className="wrap flex flex-col gap-6 py-12">
      <p className="text-[0.95rem] text-moss">How it looks in a tour&apos;s Stays. {hotel.image || hotel.images.length ? "Click the card to see its pop-up." : "Without photos, tours show only its name."}</p>
      <h1 className="font-display text-[1.6rem] font-bold tracking-[-0.02em]">Stays</h1>
      <div className="max-w-[46rem]">
        <StayList stays={[{ place: hotel.place, name: hotel.name, images: [], hotels: [hotel.slug], similar: false }]} hotels={{ [hotel.slug]: publicHotel(hotel) }} />
      </div>
    </main>
  );
}
