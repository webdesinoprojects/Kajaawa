"use client";

/**
 * The "trail ticket": a perforated stub. Before a package is picked it shows the
 * lowest price and "Book now" (takes them to pick a package); once one is picked it shows that package,
 * its lowest price until the number of people is chosen, then its total, and "Book now" (opens the enquiry popup, prefilled).
 * Notches are circles in the page (fog) colour.
 */
import type { FromPrice } from "@/features/experiences/pricing";
import { ArrowRightIcon } from "@/ui/icons";
import { CARD_PRICE, CLOSED_LABEL, formatPrice as formatInr, plural, savingPercent } from "../format";
import { bookOrEnquire, usePackageSelection } from "./selection-store";
import { SmoothAnchor } from "./smooth-anchor";

const BUTTON =
  "group inline-flex shrink-0 items-center gap-3 rounded-full bg-mandarin py-2 pr-2 pl-5 font-display font-semibold text-ink transition-transform duration-300 ease-out-expo hover:-translate-y-px";
const CLOSED = "inline-flex shrink-0 items-center rounded-full border border-fog/25 px-5 py-2.5 font-display font-semibold text-fog/75";
const ARROW = "grid size-9 place-items-center rounded-full bg-ink text-fog transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5";

/**
 * Short screens: while Group size is open under the ticket (sticky-ticket.tsx), the ticket is one
 * line, the package and its price, so every group price fits without scrolling (28 Dec 2026).
 */
const ROOM_FOR_GROUP = "[@media(max-height:800px)]:group-has-[[aria-expanded=true]]/column:hidden";
const ONE_LINE = "[@media(max-height:800px)]:group-has-[[aria-expanded=true]]/column:flex-1 [@media(max-height:800px)]:group-has-[[aria-expanded=true]]/column:flex-row [@media(max-height:800px)]:group-has-[[aria-expanded=true]]/column:items-center [@media(max-height:800px)]:group-has-[[aria-expanded=true]]/column:justify-between [@media(max-height:800px)]:group-has-[[aria-expanded=true]]/column:gap-4";

/** `online`: some package can be booked online (its dates are filled in); else the tour takes queries only. */
export function PriceTicket({ from, packageCount, online, closed }: { from: FromPrice; packageCount: number; online: boolean; /** Marked "Not available now": no button. */ closed: boolean }) {
  const picked = usePackageSelection();
  // The lowest price: of all packages, then of the picked one until the number of people is chosen; null = show the total.
  const lowest = picked ? picked.from : from;
  const amount = lowest ? lowest.price : (picked?.total ?? null);
  const compareAt = lowest ? lowest.compareAt : picked?.compareAt;
  const saving = amount != null ? savingPercent(amount, compareAt ?? undefined) : 0;
  // A custom package: no amount to show, and nothing to book online.
  const onRequest = from.price <= 0;

  return (
    <div className="relative flex flex-col overflow-hidden rounded-[1.75rem] bg-ink text-fog" aria-live="polite">
      <div className="flex items-start justify-between gap-4 p-6 pb-5 [@media(max-height:820px)]:p-5 [@media(max-height:820px)]:pb-4 [@media(max-height:800px)]:group-has-[[aria-expanded=true]]/column:py-3">
        <div className={`flex min-w-0 flex-col gap-1 ${ONE_LINE}`}>
          <span className={`label text-jade ${picked ? ROOM_FOR_GROUP : ""}`}>{picked ? "Your selection" : onRequest ? "Custom package" : "From"}</span>
          {picked ? <span title={picked.packageName} className="font-display text-[1.05rem] leading-snug font-semibold [@media(max-height:800px)]:group-has-[[aria-expanded=true]]/column:min-w-0 [@media(max-height:800px)]:group-has-[[aria-expanded=true]]/column:truncate">{picked.packageName}</span> : null}
          <span className="flex flex-wrap items-baseline gap-x-2">
            {onRequest || amount == null ? (
              <span className="font-display text-[1.6rem] leading-tight font-bold">{onRequest ? "Price on request" : "Quote on request"}</span>
            ) : (
              <>
                {picked && lowest ? <span className="text-[0.9rem]">From</span> : null}
                <span key={amount} className={`${CARD_PRICE} motion-safe:animate-[fade-in_0.4s_var(--ease-out-expo)]`}>
                  {formatInr(amount)}
                </span>
              </>
            )}
            {compareAt && saving ? <s className="font-mono text-[0.85rem] text-fog/50 tabular-nums">{formatInr(compareAt)}</s> : null}
          </span>
          <span className={`text-[0.85rem] text-fog/60 ${picked ? ROOM_FOR_GROUP : ""}`}>{picked ? (onRequest ? picked.travellers : picked.from ? `${picked.from.unit}${picked.from.varies ? " · Price may vary by group size" : ""}` : `Price for ${picked.travellers}`) : onRequest ? "We'll send you a quote" : from.unit}</span>
        </div>
        {saving ? <span className={`shrink-0 rounded-full bg-jade px-3 py-1 label text-river-deep ${ROOM_FOR_GROUP}`}>{saving}% off</span> : null}
      </div>

      <div aria-hidden="true" className={`relative mx-6 ${ROOM_FOR_GROUP} border-t border-dashed border-white/20`}>
        <span className="absolute -top-3 -left-9 size-6 rounded-full bg-fog" />
        <span className="absolute -top-3 -right-9 size-6 rounded-full bg-fog" />
      </div>

      <div className={`flex flex-wrap items-center justify-between gap-4 p-6 pt-5 ${ROOM_FOR_GROUP} [@media(max-height:820px)]:p-5 [@media(max-height:820px)]:pt-4`}>
        {picked ? (
          <SmoothAnchor href="#packages" className="font-mono text-[0.75rem] leading-relaxed text-fog/60 underline underline-offset-4 transition-colors hover:text-fog">
            Change package
          </SmoothAnchor>
        ) : (
          <span className="font-mono text-[0.75rem] leading-relaxed whitespace-nowrap text-fog/60">
            {plural(packageCount, "package", "packages")}
            <br />
            {closed ? "Booking is closed" : onRequest ? "Priced to your plan" : online ? "Book and pay online" : "Send us a query"}
          </span>
        )}
        {closed ? (
          <span className={CLOSED}>{CLOSED_LABEL}</span>
        ) : picked ? (
          <a href="#enquiry" onClick={bookOrEnquire} data-book-online={picked.bookable ? "" : undefined} className={BUTTON}>
            {picked.bookable ? "Book now" : "Send query"}
            <span className={ARROW}>
              <ArrowRightIcon />
            </span>
          </a>
        ) : onRequest ? (
          <a href="#enquiry" className={BUTTON}>
            Send query
            <span className={ARROW}>
              <ArrowRightIcon />
            </span>
          </a>
        ) : (
          <SmoothAnchor href="#packages" className={BUTTON}>
            Select package
            <span className={ARROW}>
              <ArrowRightIcon />
            </span>
          </SmoothAnchor>
        )}
      </div>
    </div>
  );
}
