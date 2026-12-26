/**
 * One row per cab: outline, name, category / seats / AC, the km or hours
 * included with extra rates, waiting, free cancellation, and the fare.
 * The whole row is the button. It follows the stock by itself (client request, 25 Dec 2026):
 * at least one cab free on the trip's days = "Book now", none = "Send query", which opens the
 * enquiry popup. No switch anywhere. Compact, price on the right (as MakeMyTrip).
 */
import { FEW_LEFT } from "@/features/cab-booking/stock-pools";
import { formatInr } from "@/features/experiences/format";
import { CheckIcon, ClockIcon } from "@/ui/icons";
import { CabPicture } from "./cab-picture";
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

/** `checking`: the free-cab check is not back yet, so the button keeps its place without its words. */
export function CabRow({ quote, freeCancelHours, onBook, onQuery, checking = false }: { quote: CabQuote; freeCancelHours: number; onBook: () => void; onQuery: () => void; checking?: boolean }) {
  const q = quote;
  const v = q.vehicle;
  const query = q.soldOut;
  // A query has no booking to cancel.
  const cancelHours = query ? 0 : freeCancelHours;
  const Row = query ? "a" : "button";
  return (
    <Row
      {...(query ? { href: "#enquiry" } : { type: "button" as const, "aria-disabled": checking || undefined })}
      onClick={checking ? undefined : query ? onQuery : onBook}
      className="group grid w-full cursor-pointer grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-2.5 rounded-xl border border-ink/10 bg-fog p-3 text-left transition-[border-color,box-shadow] duration-300 ease-out-expo hover:border-ink/30 hover:shadow-[0_18px_40px_-24px_rgb(8_44_41/0.5)] sm:grid-cols-[7.5rem_minmax(0,1fr)_auto] sm:gap-5 sm:p-4"
    >
      {/* Car, with its category on a band (as on MakeMyTrip's fuel band). */}
      <span className="relative flex aspect-square flex-col overflow-hidden rounded-lg sm:aspect-[4/3]">
        <CabPicture vehicle={v} className="min-h-0 flex-1" />
        {v.category ? <span className="bg-river py-0.5 text-center text-[0.68rem] font-semibold text-fog">{v.category}</span> : null}
      </span>

      <span className="flex min-w-0 flex-col gap-1">
        <span className="font-display text-[0.95rem] leading-tight font-semibold tracking-[-0.01em] break-words sm:text-[1.12rem]">{v.name}</span>
        <span className="text-[0.8rem] text-moss">{[`${v.seats} seats`, v.ac ? "AC" : "Non AC"].join(" · ")}</span>
        <span className="mt-1 hidden flex-col gap-1 text-[0.85rem] text-moss sm:flex">
          {quoteLines(q, cancelHours).map((l) => (
            <span key={l.text} className={`flex items-center gap-2 ${l.ok ? "text-river" : ""}`}>
              {l.ok ? <CheckIcon className="shrink-0" /> : <ClockIcon className="shrink-0 opacity-70" />}
              {l.text}
            </span>
          ))}
        </span>
        {cancelHours ? <span className="text-[0.75rem] font-medium text-river sm:hidden">Free cancellation</span> : null}
      </span>

      <span className="flex flex-col items-end gap-1 self-stretch justify-center text-right">
        {/* Decision 6 (20 Dec 2026): shown only when 3 or fewer of this cab are free for the trip's days. */}
        {q.left !== null && q.left > 0 && q.left <= FEW_LEFT ? (
          <span className="mb-1 rounded-full bg-[#fdebd3] px-2.5 py-0.5 text-[0.72rem] font-semibold text-[#9a4a06]">Only {q.left} left</span>
        ) : null}
        <span className="font-mono text-[1.05rem] leading-none font-semibold tabular-nums sm:text-[1.35rem]">{formatInr(q.fare)}</span>
        {q.note ? <span className="hidden max-w-[9rem] text-[0.7rem] text-moss tabular-nums sm:block">{q.note}</span> : null}
        {q.tip ? <span className="hidden max-w-[9rem] text-[0.7rem] font-medium text-river tabular-nums sm:block">{q.tip}</span> : null}
        {q.alt ? <span className="max-w-[9rem] text-[0.7rem] text-moss tabular-nums">Round trip same day {formatInr(q.alt)}</span> : null}
        <span
          className={`mt-2 inline-flex min-w-24 items-center justify-center rounded-full px-3 py-1.5 font-display text-[0.78rem] font-semibold sm:px-5 sm:py-2 sm:text-[0.9rem] ${checking ? "bg-ink/10 text-transparent" : "bg-ink text-fog transition-colors group-hover:bg-mandarin group-hover:text-ink"}`}
        >
          {checking ? <span aria-hidden="true">Send query</span> : query ? "Send query" : "Book now"}
        </span>
      </span>
      {/* Phones: how the price is made up gets its own row, so it never squeezes the cab's name. */}
      {q.note || q.tip ? (
        <span className="col-span-3 flex flex-col gap-0.5 border-t border-ink/10 pt-2 text-[0.8rem] tabular-nums sm:hidden">
          {q.note ? <span className="text-moss">{q.note}</span> : null}
          {q.tip ? <span className="font-medium text-river">{q.tip}</span> : null}
        </span>
      ) : null}
    </Row>
  );
}
