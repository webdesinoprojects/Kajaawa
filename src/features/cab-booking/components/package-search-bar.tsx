"use client";

/**
 * Slim summary bar for /taxi-packages/ once a search filter is active, keeping
 * the matching package cards visible above the fold. Clicking "Modify search"
 * opens the booking box inside a drawer.
 */
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import type { BoxConfig } from "../server/fare-engine";
import { BookingBox, type BoxInitial } from "./booking-box";
import { Drawer, DRAWER_BODY } from "./drawer";

type Props = {
  locationLabel: string;
  durationLabel: string;
  box: { config: BoxConfig; initial: BoxInitial };
};

export function PackageSearchBar({ locationLabel, durationLabel, box }: Props) {
  const [modify, setModify] = useState(false);
  const query = useSearchParams().toString();
  const [shownFor, setShownFor] = useState(query);
  if (query !== shownFor) {
    setShownFor(query);
    setModify(false);
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border border-ink/10 bg-fog px-4 py-3 md:px-6 md:py-3.5">
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-8 gap-y-2">
          <p className="font-display text-[1.05rem] font-semibold tracking-[-0.01em] md:text-[1.25rem]">
            {locationLabel}
          </p>

          <dl className="flex flex-wrap items-center gap-x-6 gap-y-1.5 text-[0.85rem] md:gap-x-10">
            <div className="flex flex-col">
              <dt className="text-[0.72rem] text-moss">Service</dt>
              <dd className="font-semibold">Sightseeing Taxi</dd>
            </div>
            <div className="flex flex-col">
              <dt className="text-[0.72rem] text-moss">Location</dt>
              <dd className="font-semibold">{locationLabel}</dd>
            </div>
            <div className="flex flex-col">
              <dt className="text-[0.72rem] text-moss">Duration</dt>
              <dd className="font-semibold">{durationLabel}</dd>
            </div>
          </dl>
        </div>

        <button
          type="button"
          onClick={() => setModify(true)}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-ink/15 bg-cloud px-3.5 py-2 font-display text-[0.9rem] font-semibold text-river transition-colors hover:border-river hover:bg-river/10"
        >
          <PencilIcon />
          Modify search
        </button>
      </div>

      <Drawer open={modify} onOpenChange={setModify} title="Modify search" wide>
        <div className={`${DRAWER_BODY} p-3 md:p-5`}>
          <BookingBox config={box.config} initial={box.initial} inPopup stacked />
        </div>
      </Drawer>
    </>
  );
}

function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinejoin="round" aria-hidden="true">
      <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />
    </svg>
  );
}
