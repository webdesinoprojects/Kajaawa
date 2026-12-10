"use client";

/**
 * The bottom bar's main button on experience pages:
 *  - nothing picked yet → "Select package" (scrolls to the packages);
 *  - a package picked → "Book now" (opens the booking, or "Send query" for a package
 *    that only takes queries), wherever the visitor has scrolled.
 */
import { bookOrEnquire, usePackageSelection } from "./selection-store";
import { SmoothAnchor } from "./smooth-anchor";

const CLASS = "flex flex-1 items-center justify-center rounded-full bg-mandarin px-5 py-3 font-display text-base font-semibold text-ink transition-colors hover:bg-jade md:flex-none md:px-6";

export function BookingDockButton() {
  const picked = usePackageSelection();

  // Nothing picked yet: "Select package" (scrolls to the packages). Once a package is picked: "Book now".
  if (picked) {
    return (
      <a href="#enquiry" onClick={bookOrEnquire} data-book-online={picked.bookable ? "" : undefined} className={CLASS}>
        {picked.bookable ? "Book now" : "Send query"}
      </a>
    );
  }
  return (
    <SmoothAnchor href="#packages" className={CLASS}>
      Select package
    </SmoothAnchor>
  );
}
