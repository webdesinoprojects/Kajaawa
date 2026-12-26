import Link from "next/link";
import type { TaxiCabCard } from "@/features/cab-booking/server/fare-engine";
import { formatInr } from "@/features/experiences/format";
import { ArrowRightIcon } from "@/ui/icons";
import { CabPicture } from "./cab-picture";

/**
 * A taxi page's cab cards (client request, 20 Dec 2026): the same cards as a cab page's
 * "taxi fare & cab options" (route-sections.tsx), each opening its search.
 */
export function TaxiCabCards({ cards }: { cards: TaxiCabCard[] }) {
  return (
    // From tablets up, rows of 3 (6 on wide screens) at a fixed width, centred: 1, 5 or 6 cabs
    // sit in the middle with no gap left on the right (client request, 20 Dec 2026).
    <ul className="scrollbar-none -mx-(--gutter-x) flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-(--gutter-x) px-(--gutter-x) pb-1 md:mx-0 md:flex-wrap md:justify-center md:gap-4 md:overflow-visible md:px-0">
      {cards.map((c) => (
        <li key={c.vehicle.id} className="w-[46vw] max-w-52 shrink-0 snap-start md:w-[calc((100%-2rem)/3)] md:max-w-none lg:w-[calc((100%-5rem)/6)]">
          <Link
            href={c.href}
            prefetch
            className="group flex h-full w-full flex-col gap-3 rounded-xl border border-ink/10 bg-fog p-4 text-left transition-[border-color,translate] duration-300 ease-out-expo hover:-translate-y-px hover:border-ink/30"
          >
            <CabPicture vehicle={c.vehicle} className="aspect-4/3 overflow-hidden" />
            <span className="flex flex-col gap-1">
              <span className="font-display text-[0.98rem] leading-snug font-semibold">{c.vehicle.category}</span>
              <span className="text-[0.8rem] text-moss">
                {c.vehicle.name} · {c.vehicle.seats} seats · {c.vehicle.ac ? "AC" : "Non AC"}
              </span>
            </span>
            <span className="mt-auto flex flex-wrap items-end justify-between gap-2 border-t border-ink/10 pt-3">
              <span className="flex min-w-min flex-1 basis-0 flex-col">
                <span className="font-mono text-[1.1rem] font-semibold tabular-nums">{formatInr(c.fare)}</span>
                <span className="text-[0.7rem] text-moss">{c.note}</span>
              </span>
              <span className="ml-auto grid size-8 shrink-0 place-items-center rounded-full bg-ink text-fog transition-colors group-hover:bg-mandarin">
                <ArrowRightIcon />
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
