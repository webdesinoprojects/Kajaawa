"use client";

/**
 * The results screen: a summary bar (route, trip type, date) with Modify, then
 * either a "call us" message (rule broken or no online fare), or the distance
 * banner and the cab rows. Choosing a cab opens Review booking; its Edit link
 * comes back here and opens Modify.
 *
 * "Book cabs online" off (Cab fares → Settings, 24 Dec 2026): the same fares, but choosing a cab
 * opens the enquiry popup with the trip filled in. Stock doesn't matter to a query, so no cab
 * shows as sold out.
 */
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import type { BoxConfig } from "../server/fare-engine";
import { ENQUIRY_PREFILL_EVENT } from "@/features/enquiry/components/enquiry-form";
import { formatInr } from "@/features/experiences/format";
import { PhoneIcon } from "@/ui/icons";
import { BookingBox, type BoxInitial } from "./booking-box";
import { CabRow } from "./cab-rows";
import { Drawer, DRAWER_BODY } from "./drawer";
import { ReviewSheet } from "./review-sheet";
import type { CabQuote, ReviewTrip } from "../cab-booking.types";

type Props = {
  summary: { title: string; chip: string; when: string };
  box: { config: BoxConfig; initial: BoxInitial };
  /** Rule problems (the search box opens straight away). */
  errors: string[];
  /** No online fare for this trip. */
  missing: string | null;
  banner: string | null;
  daysNote: string | null;
  quotes: CabQuote[];
  trip: ReviewTrip | null;
  preselect?: string;
};

export function ResultsView({ summary, box, errors, missing, banner, daysNote, quotes, trip, preselect }: Props) {
  const [modify, setModify] = useState(false);
  // A new search from Modify: close it once the new results are showing.
  const query = useSearchParams().toString();
  const [shownFor, setShownFor] = useState(query);
  if (query !== shownFor) {
    setShownFor(query);
    setModify(false);
  }
  const online = box.config.settings.onlineBooking;
  const [chosen, setChosen] = useState<CabQuote | null>(() => (online && preselect ? (quotes.find((q) => q.vehicle.id === preselect && !q.soldOut) ?? null) : null));
  const [review, setReview] = useState(!!chosen);
  const phone = box.config.settings.phone;
  const tel = `tel:${phone.replace(/[^0-9+]/g, "")}`;
  /** Fills the enquiry popup's message with the trip (and the cab chosen). */
  const prefill = (q?: CabQuote) => {
    const cab = q ? ` Cab: ${q.vehicle.name}, ${formatInr(q.fare)}.` : "";
    window.dispatchEvent(new CustomEvent(ENQUIRY_PREFILL_EVENT, { detail: { message: `Hi, I need a cab: ${summary.title} (${summary.chip}). ${summary.when}.${cab}` } }));
  };
  const askInstead = online ? undefined : () => prefill();

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      {/* Summary: one slim bar, Edit opens the search (as MakeMyTrip). */}
      <div className="flex items-center justify-between gap-3 rounded-xl border border-ink/10 bg-fog px-4 py-3 md:px-5 md:py-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            {/* Wraps, never cut ("Shillong → Guw…" on a phone, 21 Dec 2026 test). */}
            <strong className="min-w-0 font-display text-[1.05rem] leading-tight font-semibold tracking-[-0.01em] [overflow-wrap:anywhere] md:text-[1.3rem]">{summary.title}</strong>
            <span className="rounded-full bg-jade/60 px-2.5 py-0.5 text-[0.72rem] font-semibold text-river-deep">{summary.chip}</span>
          </p>
          <p className="text-[0.82rem] text-moss md:text-[0.92rem]">{summary.when}</p>
        </div>
        {errors.length ? null : (
          <button type="button" onClick={() => setModify(true)} className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 py-2 font-display text-[0.92rem] font-semibold text-river transition-colors hover:bg-river/10">
            <PencilIcon />
            Modify Search
          </button>
        )}
      </div>

      {errors.length ? (
        <>
          <Alert lines={errors} tel={tel} cta="Call us" />
          <BookingBox config={box.config} initial={box.initial} />
        </>
      ) : missing ? (
        <Alert lines={[missing]} tel={tel} cta={`Call ${phone} for a quote`} onQuery={askInstead} />
      ) : (
        <>
          {banner ? <p className="px-1 text-[0.85rem] text-moss">{banner}</p> : null}
          {daysNote ? <p className="text-[0.92rem] text-moss">{daysNote}</p> : null}
          {quotes.length ? (
            <ul className="flex flex-col gap-2.5 sm:gap-3">
              {quotes.map((q) => (
                <li key={q.vehicle.id}>
                  {online ? (
                    <CabRow
                      quote={q}
                      freeCancelHours={trip?.freeCancelHours ?? 0}
                      onSelect={() => {
                        setChosen(q);
                        setReview(true);
                      }}
                    />
                  ) : (
                    <CabRow quote={{ ...q, soldOut: false, left: null }} freeCancelHours={0} query selectLabel="Send query" onSelect={() => prefill(q)} />
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <Alert lines={["No cabs are priced for this trip yet. Please call us for a quote."]} tel={tel} cta="Call us" onQuery={askInstead} />
          )}
        </>
      )}

      {/* Modify search */}
      <Drawer open={modify} onOpenChange={setModify} title="Modify search" wide>
        <div className={`${DRAWER_BODY} p-3 md:p-5`}>
          <BookingBox config={box.config} initial={box.initial} inPopup stacked />
        </div>
      </Drawer>

      {trip && online ? (
        <ReviewSheet
          trip={trip}
          quote={chosen}
          open={review}
          onOpenChange={setReview}
          onEdit={() => {
            setReview(false);
            setModify(true);
          }}
        />
      ) : null}
    </div>
  );
}

/** `onQuery`: also offers "Send query" (fills the popup as it opens). */
function Alert({ lines, tel, cta, onQuery }: { lines: string[]; tel: string; cta: string; onQuery?: () => void }) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-2xl border border-mandarin/40 bg-mandarin/10 p-6">
      {lines.map((l) => (
        <p key={l} className="max-w-[60ch] leading-relaxed">
          {l}
        </p>
      ))}
      <div className="flex flex-wrap gap-3">
        {onQuery ? (
          <a href="#enquiry" onClick={onQuery} className="inline-flex items-center rounded-full bg-mandarin px-5 py-3 font-display font-semibold text-ink transition-transform hover:-translate-y-px">
            Send query
          </a>
        ) : null}
        <a href={tel} className="inline-flex items-center gap-2.5 rounded-full bg-ink px-5 py-3 font-display font-semibold text-fog transition-transform hover:-translate-y-px">
          <PhoneIcon />
          {cta}
        </a>
      </div>
    </div>
  );
}

function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinejoin="round" aria-hidden="true">
      <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />
    </svg>
  );
}
