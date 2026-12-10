"use client";

import { useEffect, useState } from "react";
import { EXPERIENCE_BOOK_EVENT, usePackageSelection } from "@/features/experiences/components/selection-store";
import type { TourBookingInfo } from "@/features/experiences/components/package-picker";
import { TourBooking } from "./tour-booking";

/**
 * Connects the shared package picker to the tour booking drawer. The picker announces
 * "Book now" (EXPERIENCE_BOOK_EVENT) with a picked package; on a tour page that package is
 * one of the tour's prices (its id is "tier-<n>"), so the tour booking opens for that price.
 */
export function TourBookingBridge({ tour }: { tour: TourBookingInfo }) {
  const [open, setOpen] = useState(false);
  const pick = usePackageSelection();
  useEffect(() => {
    const onBook = () => setOpen(true);
    window.addEventListener(EXPERIENCE_BOOK_EVENT, onBook);
    return () => window.removeEventListener(EXPERIENCE_BOOK_EVENT, onBook);
  }, []);

  const index = pick ? Number(/^tier-(\d+)$/.exec(pick.packageId)?.[1]) : NaN;
  const tier = Number.isInteger(index) ? tour.tiers[index] : undefined;
  if (!pick?.bookable || !tier || tier.amount == null) return null;

  return (
    <TourBooking
      open={open}
      onOpenChange={setOpen}
      pick={{ slug: tour.slug, title: tour.title, tier: index, tierName: tier.name ?? "", amount: tier.amount, adultsMax: tour.adultsMax, childrenMax: tour.childrenMax }}
    />
  );
}
