/**
 * One row per cab: outline, name, category / seats / AC, the km or hours
 * included with extra rates, waiting, free cancellation, and the fare.
 * The whole row is the button (phones: tap the card; tablet up also shows "Select");
 * sold-out rows cannot be chosen. Compact, price on the right (as MakeMyTrip).
 */
import { FEW_LEFT } from "@/features/cab-booking/stock-pools";
import { formatInr } from "@/features/experiences/format";
import { CheckIcon, ClockIcon } from "@/ui/icons";
import { CarArt } from "./car-art";
import type { CabQuote } from "../cab-booking.types";

const rate = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 1 });

/** Lines under the cab name (also reused on the review screen). */
export function quoteLines(q: CabQuote, freeCancelHours: number): { text: string; ok?: boolean }[] {
  const v = q.vehicle;
  const out: { text: string; ok?: boolean }[] = [];
  if (q.hours) {
    out.push({ text: `${q.hours} hrs / ${q.km.toLocaleString("en-IN")} km included` });
    const extras = [v.extraKm ? `Extra ₹${rate(v.extraKm)}/km` : "", v.extraHour ? `Extra ₹${rate(v.extraHour)}/hr` : ""].filter(Boolean);
    if (extras.length) out.push({ text: extras.join(" · ") });
  } else if (q.km) {
    out.push({ text: v.extraKm ? `${q.km.toLocaleString("en-IN")} km included · ₹${rate(v.extraKm)}/km after` : `${q.km.toLocaleString("en-IN")} km included` });
  }
  if (q.wait) out.push({ text: `${q.wait} min free waiting after landing` });
  else if (v.waiting && !q.hours) out.push({ text: `Waiting ₹${rate(v.waiting)}/hour` });
  if (freeCancelHours) out.push({ text: `Free cancellation up to ${freeCancelHours} hours before the ride`, ok: true });
  return out;
}

export const vehicleMeta = (q: CabQuote) => [q.vehicle.category, `${q.vehicle.seats} seats`, q.vehicle.ac ? "AC" : "Non AC"].filter(Boolean);

export function CabRow({ quote, freeCancelHours, onSelect, selectLabel = "Select" }: { quote: CabQuote; freeCancelHours: number; onSelect?: () => void; selectLabel?: string }) {
  const q = quote;
  const v = q.vehicle;
  return (
    <button
      type="button"
      disabled={q.soldOut}
      onClick={onSelect}
      className="group grid w-full cursor-pointer grid-cols-[4.75rem_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-ink/10 bg-fog p-3 text-left transition-[border-color,box-shadow] duration-300 ease-out-expo hover:border-ink/30 hover:shadow-[0_18px_40px_-24px_rgb(8_44_41/0.5)] disabled:cursor-not-allowed disabled:opacity-60 sm:grid-cols-[7.5rem_minmax(0,1fr)_auto] sm:gap-5 sm:p-4"
    >
      {/* Car, with its category on a band (as on MakeMyTrip's fuel band). */}
      <span className="relative flex aspect-square flex-col overflow-hidden rounded-lg bg-cloud sm:aspect-[4/3]">
        <span className="grid flex-1 place-items-center px-2">
          {v.image ? (
            // eslint-disable-next-line @next/next/no-img-element -- admin-uploaded cab photos arrive later
            <img src={v.image} alt="" loading="lazy" decoding="async" className="max-h-full w-full object-contain" />
          ) : (
            <CarArt shape={v.shape} className="w-full" />
          )}
        </span>
        {v.category ? <span className="bg-river py-0.5 text-center text-[0.68rem] font-semibold text-fog">{v.category}</span> : null}
      </span>

      <span className="flex min-w-0 flex-col gap-1">
        <span className="font-display text-[1.02rem] leading-tight font-semibold tracking-[-0.01em] sm:text-[1.12rem]">{v.name}</span>
        <span className="text-[0.8rem] text-moss">{[`${v.seats} seats`, v.ac ? "AC" : "Non AC"].join(" · ")}</span>
        <span className="mt-1 hidden flex-col gap-1 text-[0.85rem] text-moss sm:flex">
          {quoteLines(q, freeCancelHours).map((l) => (
            <span key={l.text} className={`flex items-center gap-2 ${l.ok ? "text-river" : ""}`}>
              {l.ok ? <CheckIcon className="shrink-0" /> : <ClockIcon className="shrink-0 opacity-70" />}
              {l.text}
            </span>
          ))}
        </span>
        {freeCancelHours && !q.soldOut ? <span className="text-[0.75rem] font-medium text-river sm:hidden">Free cancellation</span> : null}
      </span>

      <span className="flex flex-col items-end gap-1 self-stretch justify-center text-right">
        {q.soldOut ? (
          <span className="rounded-full bg-ink/10 px-3 py-1 text-[0.8rem] font-semibold text-moss">Sold out</span>
        ) : (
          <>
            {/* Decision 6 (20 Dec 2026): shown only when 3 or fewer of this cab are free for the trip's days. */}
            {q.left !== null && q.left > 0 && q.left <= FEW_LEFT ? (
              <span className="mb-1 rounded-full bg-[#fdebd3] px-2.5 py-0.5 text-[0.72rem] font-semibold text-[#9a4a06]">Only {q.left} left</span>
            ) : null}
            <span className="font-mono text-[1.15rem] leading-none font-semibold tabular-nums sm:text-[1.35rem]">{formatInr(q.fare)}</span>
            {q.note ? <span className="max-w-[9rem] text-[0.7rem] text-moss tabular-nums">{q.note}</span> : null}
            {q.alt ? <span className="max-w-[9rem] text-[0.7rem] text-moss tabular-nums">Round trip same day {formatInr(q.alt)}</span> : null}
            <span className="mt-2 hidden min-w-24 items-center justify-center rounded-full bg-ink px-5 py-2 font-display text-[0.9rem] font-semibold text-fog transition-colors group-hover:bg-mandarin group-hover:text-ink sm:inline-flex">
              {selectLabel}
            </span>
          </>
        )}
      </span>
    </button>
  );
}
