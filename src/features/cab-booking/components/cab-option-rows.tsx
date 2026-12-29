import Link from "next/link";
import type { Vehicle } from "@/content/cab-booking/schema";
import { formatInr } from "@/features/experiences/format";
import { ArrowRightIcon } from "@/ui/icons";
import { CabPicture } from "./cab-picture";

export type CabOption = { vehicle: Vehicle; fare: number; note: string; href: string };

/**
 * "… taxi fare & cab options" on cab pages and taxi pages: one full-width row per cab, one below
 * the other on phones and desktop (client request, 29 Dec 2026: like MakeMyTrip and Goibibo, no
 * sideways swiping). Same look as the search results' rows (cab-rows.tsx); each opens its search,
 * which knows the date and so shows "Book now" or "Send query".
 */
export function CabOptionRows({ options }: { options: CabOption[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {options.map(({ vehicle: v, fare, note, href }) => (
        <li key={v.id}>
          <Link
            prefetch
            href={href}
            className="group grid w-full grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-ink/10 bg-fog p-3 text-left transition-[border-color,box-shadow] duration-300 ease-out-expo hover:border-ink/30 hover:shadow-[0_18px_40px_-24px_rgb(8_44_41/0.5)] sm:grid-cols-[7.5rem_minmax(0,1fr)_auto] sm:gap-5 sm:p-4"
          >
            <CabPicture vehicle={v} className="aspect-4/3 overflow-hidden" />
            <span className="flex min-w-0 flex-col gap-1">
              <span className="font-display text-[0.98rem] leading-tight font-semibold tracking-[-0.01em] sm:text-[1.12rem]">{v.category}</span>
              <span className="text-[0.8rem] break-words text-moss sm:text-[0.88rem]">
                {v.name} · {v.seats} seats · {v.ac ? "AC" : "Non AC"}
              </span>
            </span>
            <span className="flex items-center gap-3 text-right sm:gap-5">
              <span className="flex flex-col items-end gap-1">
                <span className="font-mono text-[1.1rem] leading-none font-semibold tabular-nums sm:text-[1.35rem]">{formatInr(fare)}</span>
                <span className="max-w-[5.5rem] text-[0.7rem] leading-snug text-moss sm:max-w-none sm:text-[0.8rem]">{note}</span>
              </span>
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-ink text-fog transition-colors group-hover:bg-mandarin sm:size-9">
                <ArrowRightIcon />
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
