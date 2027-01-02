"use client";

/**
 * The bottom bar's main button on experience and tour pages (mobile & desktop):
 *  - nothing picked yet, or scrolled away from the package options → "Select package"
 *    (scrolls back to `#packages`);
 *  - a package picked while viewing the package options → "Book now" (or "Send query").
 * Under the words, the price (client request, 29 Dec 2026: phones showed none until the visitor
 * scrolled to the packages): the lowest one, then the picked package's lowest,
 * and its total once the number of people is chosen (30 Dec 2026). Not on desktop,
 * where the price ticket beside the page has it.
 */
import { useEffect, useState } from "react";
import type { FromPrice } from "@/features/experiences/pricing";
import { CLOSED_LABEL, formatPrice } from "../format";
import { bookOrEnquire, usePackageSelection } from "./selection-store";
import { SmoothAnchor } from "./smooth-anchor";

const CLASS = "flex min-w-0 flex-1 flex-col items-center justify-center rounded-full bg-mandarin px-4 py-1 max-[359px]:px-2 font-display text-base leading-tight font-semibold text-ink transition-colors hover:bg-jade md:flex-none md:px-6 lg:py-3";

/** `closed`: the tour is marked "Not available now", so there is nothing to press. */
export function BookingDockButton({ from, closed }: { from: FromPrice; closed: boolean }) {
  const picked = usePackageSelection();
  const lowest = picked ? picked.from : from;
  const price = picked && !lowest
    ? { before: "", amount: picked.total != null ? formatPrice(picked.total) : "Quote on request", after: picked.total != null ? `for ${picked.travellers}` : "" }
    : { before: lowest && lowest.price > 0 ? "From" : "", amount: formatPrice(lowest?.price ?? 0), after: lowest && lowest.price > 0 ? lowest.unit : "" };
  const priceLine = (
    <span className="max-w-full truncate text-[0.82rem] leading-tight font-medium tabular-nums max-[359px]:text-[0.76rem] lg:hidden">
      {price.before} <strong className="text-[0.92rem] font-bold">{price.amount}</strong> {price.after}
    </span>
  );
  const [packagesVisible, setPackagesVisible] = useState(false);

  useEffect(() => {
    const target = document.getElementById("packages-options") ?? document.getElementById("packages");
    if (!target) return;
    const io = new IntersectionObserver(
      ([entry]) => setPackagesVisible(Boolean(entry?.isIntersecting)),
      { threshold: 0.05 },
    );
    io.observe(target);
    return () => io.disconnect();
  }, []);

  if (closed) return <span className="flex min-w-0 flex-1 items-center justify-center rounded-full bg-fog/15 px-4 py-2 text-center font-display text-base leading-tight font-semibold text-fog md:flex-none md:px-6 lg:py-3">{CLOSED_LABEL}</span>;
  if (picked && packagesVisible) {
    return (
      <a href="#enquiry" onClick={bookOrEnquire} data-book-online={picked.bookable ? "" : undefined} className={CLASS}>
        {picked.bookable ? "Book now" : "Send query"}
        {priceLine}
      </a>
    );
  }
  return (
    <SmoothAnchor href="#packages" className={CLASS}>
      Select package
      {priceLine}
    </SmoothAnchor>
  );
}
