"use client";

/**
 * The Stays section of a tour or experience package (16 Dec 2026). Each stay ("Shillong · 2
 * nights") shows the hotels it picks from Admin → Hotels: a hotel with photos is a card (photo,
 * name, type, stars) that opens its pop-up (gallery, description, facilities); a hotel without
 * photos yet, or a draft, is its plain name, as before. "or similar" follows when the stay says
 * so. A stay that picks no hotels shows its typed line, as before.
 */
import { useState } from "react";
import { HOTEL_FACILITIES, hotelTypeLabel } from "@/content/hotels/schema";
import type { PackageHotel } from "@/content/experiences/schema";
import { Drawer, DRAWER_BODY } from "@/features/cab-booking/components/drawer";
import { Lightbox } from "@/features/experiences/components/experience-gallery";
import { plural } from "@/features/experiences/format";
import { BlurImage as Image } from "@/ui/blur-image";
import { CheckIcon, GridIcon, StarIcon } from "@/ui/icons";
import type { PublicHotel } from "../hotel-card.types";

export function StayList({ stays, hotels }: { stays: PackageHotel[]; hotels: Record<string, PublicHotel> }) {
  const [open, setOpen] = useState<PublicHotel | null>(null);
  return (
    <>
      <ul className="flex flex-col gap-7">
        {stays.map((s, i) => (
          <li key={`${s.place}-${i}`} className="flex flex-col gap-3">
            <p className="label text-moss">
              {s.place}
              {s.nights ? ` · ${plural(s.nights, "night", "nights")}` : ""}
            </p>
            <Stay stay={s} hotels={hotels} onOpen={setOpen} />
          </li>
        ))}
      </ul>
      <HotelDialog hotel={open} onClose={() => setOpen(null)} />
    </>
  );
}

function Stay({ stay, hotels, onOpen }: { stay: PackageHotel; hotels: Record<string, PublicHotel>; onOpen: (h: PublicHotel) => void }) {
  const picked = stay.hotels.map((slug) => hotels[slug]).filter((h): h is PublicHotel => Boolean(h));
  // Picks no hotel the page can read (none picked, or all failing their check): its typed line.
  if (!picked.length) {
    return (
      <div className="flex flex-col gap-1.5 rounded-2xl bg-cloud p-5">
        <span className="font-medium">{stay.name}</span>
        {stay.stars ? <Stars n={stay.stars} /> : null}
      </div>
    );
  }
  const cards = picked.filter((h) => h.photos.length);
  const plain = picked.filter((h) => !h.photos.length).map((h) => h.name);
  return (
    <div className="flex flex-col gap-3">
      {cards.length ? (
        <ul className="scrollbar-none -mx-(--gutter-x) flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-(--gutter-x) px-(--gutter-x) pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0">
          {cards.map((h) => (
            <li key={h.slug} className="w-[80%] shrink-0 snap-start sm:w-auto">
              <HotelCard hotel={h} onOpen={() => onOpen(h)} />
            </li>
          ))}
        </ul>
      ) : null}
      {plain.length ? (
        <p className="rounded-2xl bg-cloud px-5 py-4 font-medium">
          {plain.join(", ")}
          {stay.similar ? <span className="font-normal text-moss"> or similar</span> : null}
        </p>
      ) : stay.similar ? (
        <p className="text-[0.9rem] text-moss">Or a similar stay.</p>
      ) : null}
    </div>
  );
}

function HotelCard({ hotel, onOpen }: { hotel: PublicHotel; onOpen: () => void }) {
  const cover = hotel.photos[0]!;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${hotel.name}: photos and details`}
      className="group flex h-full w-full cursor-pointer flex-col overflow-hidden rounded-2xl bg-cloud text-left focus-visible:outline-offset-2"
    >
      <span className="relative block aspect-[16/10] overflow-hidden">
        <Image src={cover.src} alt="" fill sizes="(min-width: 640px) 320px, 80vw" className="object-cover transition-transform duration-[1.2s] ease-out-expo group-hover:scale-[1.02]" />
        {hotel.photos.length > 1 ? (
          <span className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-full bg-fog/90 px-3 py-1.5 text-[0.8rem] font-medium text-ink backdrop-blur">
            <GridIcon />
            {hotel.photos.length} photos
          </span>
        ) : null}
      </span>
      <span className="flex flex-col gap-1.5 p-5">
        <span className="font-medium decoration-mandarin decoration-2 underline-offset-4 group-hover:underline">{hotel.name}</span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.85rem] text-moss">
          <span className="rounded-full border border-ink/15 px-2.5 py-0.5">{hotelTypeLabel(hotel.type)}</span>
          {hotel.stars ? <Stars n={hotel.stars} /> : null}
        </span>
      </span>
    </button>
  );
}

function Stars({ n }: { n: number }) {
  return (
    <span className="flex items-center gap-0.5 text-[0.85rem] text-mandarin" aria-label={`${n}-star`}>
      {Array.from({ length: n }, (_, i) => (
        <StarIcon key={i} />
      ))}
    </span>
  );
}

/** A hotel's pop-up, in the middle of the screen (phones: rises from the bottom): its photos (tap one for the full-screen viewer), what it is, its description and facilities. */
function HotelDialog({ hotel, onClose }: { hotel: PublicHotel | null; onClose: () => void }) {
  const [viewer, setViewer] = useState(false);
  const [index, setIndex] = useState(0);
  const facilities = HOTEL_FACILITIES.filter((f) => hotel?.facilities.includes(f.id));
  return (
    <>
      <Drawer open={Boolean(hotel)} onOpenChange={(o) => !o && onClose()} title={hotel?.name ?? ""} popup>
        {hotel ? (
          <div className={`${DRAWER_BODY} flex flex-col gap-6 pb-8`}>
            <ul className="scrollbar-none flex snap-x snap-mandatory scroll-px-4 gap-2 overflow-x-auto px-4 pt-4 md:scroll-px-6 md:px-6">
              {hotel.photos.map((p, i) => (
                <li key={p.src} className={`shrink-0 snap-start ${hotel.photos.length === 1 ? "w-full" : "w-[85%]"}`}>
                  <button
                    type="button"
                    onClick={() => {
                      setIndex(i);
                      setViewer(true);
                    }}
                    aria-label={`View photo ${i + 1} of ${hotel.photos.length} full screen`}
                    className="relative block aspect-[16/10] w-full cursor-zoom-in overflow-hidden rounded-xl focus-visible:outline-offset-2"
                  >
                    <Image src={p.src} alt={p.alt} fill sizes="(min-width: 768px) 690px, 85vw" className="object-cover" />
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-2 px-4 md:px-6">
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[0.9rem] text-moss">
                <span className="rounded-full border border-ink/15 px-2.5 py-0.5">{hotelTypeLabel(hotel.type)}</span>
                {hotel.stars ? <Stars n={hotel.stars} /> : null}
                <span>{hotel.place}</span>
              </p>
              {hotel.description ? <p className="max-w-[60ch] text-[1rem] leading-relaxed text-ink/85">{hotel.description}</p> : null}
            </div>
            {facilities.length ? (
              <div className="flex flex-col gap-3 px-4 md:px-6">
                <h3 className="font-display text-[1.05rem] font-semibold">Facilities</h3>
                <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-[0.95rem]">
                  {facilities.map((f) => (
                    <li key={f.id} className="flex items-center gap-2">
                      <CheckIcon className="shrink-0 text-river" />
                      {f.label}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}
      </Drawer>
      {hotel && viewer ? <Lightbox photos={hotel.photos} title={hotel.name} open onOpenChange={(o) => !o && setViewer(false)} index={index} setIndex={setIndex} /> : null}
    </>
  );
}
