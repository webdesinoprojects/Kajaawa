import Link from "next/link";
import type { TaxiCabCard } from "@/features/cab-booking/server/fare-engine";
import { formatInr } from "@/features/experiences/format";
import { ArrowRightIcon } from "@/ui/icons";
import { CarArt } from "./car-art";

/**
 * A taxi page's cab cards (client request, 20 Dec 2026): the same cards as a cab page's
 * "taxi fare & cab options" (route-sections.tsx), each opening its search.
 */
export function TaxiCabCards({ cards }: { cards: TaxiCabCard[] }) {
  return (
    <ul className="scrollbar-none -mx-(--gutter-x) flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-(--gutter-x) px-(--gutter-x) pb-1 md:mx-0 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible md:px-0 lg:grid-cols-6">
      {cards.map((c) => (
        <li key={c.vehicle.id} className="w-[46vw] max-w-52 shrink-0 snap-start md:w-auto md:max-w-none">
          <Link
            href={c.href}
            className="group flex h-full w-full flex-col gap-3 rounded-xl border border-ink/10 bg-fog p-4 text-left transition-[border-color,translate] duration-300 ease-out-expo hover:-translate-y-px hover:border-ink/30"
          >
            <span className="grid aspect-4/3 place-items-center rounded-lg bg-cloud px-3">
              <CarArt shape={c.vehicle.shape} className="w-full" />
            </span>
            <span className="flex flex-col gap-1">
              <span className="font-display text-[0.98rem] leading-snug font-semibold">{c.vehicle.category}</span>
              <span className="text-[0.8rem] text-moss">
                {c.vehicle.name} · {c.vehicle.seats} seats · {c.vehicle.ac ? "AC" : "Non AC"}
              </span>
            </span>
            <span className="mt-auto flex items-end justify-between gap-2 border-t border-ink/10 pt-3">
              <span className="flex flex-col">
                <span className="font-mono text-[1.1rem] font-semibold tabular-nums">{formatInr(c.fare)}</span>
                <span className="text-[0.7rem] text-moss">{c.note}</span>
              </span>
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ink text-fog transition-colors group-hover:bg-mandarin">
                <ArrowRightIcon />
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
