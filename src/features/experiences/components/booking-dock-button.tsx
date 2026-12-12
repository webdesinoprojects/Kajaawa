"use client";

/**
 * The bottom bar's main button on experience and tour pages (mobile & desktop):
 *  - nothing picked yet, or scrolled away from the package options → "Select package"
 *    (scrolls back to `#packages`);
 *  - a package picked while viewing the package options → "Book now" (or "Send query").
 */
import { useEffect, useState } from "react";
import { bookOrEnquire, usePackageSelection } from "./selection-store";
import { SmoothAnchor } from "./smooth-anchor";

const CLASS = "flex flex-1 items-center justify-center rounded-full bg-mandarin px-5 py-3 font-display text-base font-semibold text-ink transition-colors hover:bg-jade md:flex-none md:px-6";

export function BookingDockButton() {
  const picked = usePackageSelection();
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

  if (picked && packagesVisible) {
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
