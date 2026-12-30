"use client";

/**
 * The package the visitor has picked, shared outside the package picker: the
 * price ticket, the phone bottom bar and the enquiry popup all show it.
 * `null` until the visitor actually picks a package (or changes travellers).
 */
import { useSyncExternalStore } from "react";
import { ENQUIRY_PREFILL_EVENT } from "@/features/enquiry/components/enquiry-form";
import type { FromPrice, Selection } from "../pricing";

export type PackageSelection = {
  packageName: string;
  /** Null when the group size needs a custom quote. */
  total: number | null;
  /** Can be booked and paid online: priced, and the package's "Book online" switch is on. Otherwise it is a query. */
  bookable: boolean;
  compareAt: number | null;
  /**
   * The package's lowest price, shown by the price ticket and the phone bar until the visitor
   * chooses how many people (client request, 30 Dec 2026); null once chosen: they show `total`.
   */
  from: (FromPrice & { /** The starting number of people pays another price. */ varies: boolean }) | null;
  travellers: string;
  /** Ready-made enquiry message for the form. */
  message: string;
  /** For booking online: the package's id and the picker's selection. */
  packageId: string;
  selection: Selection;
};

/** Opens the online booking drawer (listened to by the package picker). */
export const EXPERIENCE_BOOK_EVENT = "kajaawa:experience-book";

let current: PackageSelection | null = null;
const listeners = new Set<() => void>();

export function setPackageSelection(next: PackageSelection | null) {
  current = next;
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePackageSelection() {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
}

/** Fill the enquiry form with the current selection. Call it from a link to `#enquiry`. */
export function prefillBooking() {
  if (current) window.dispatchEvent(new CustomEvent(ENQUIRY_PREFILL_EVENT, { detail: { message: current.message } }));
}

/**
 * "Book now" on a link to `#enquiry`: a priced pick opens the online booking drawer
 * (paid in full, BOOKING_AND_PAYMENT.md 7f); a group size that needs a quote still
 * goes to the enquiry form, filled in.
 */
export function bookOrEnquire(e?: { preventDefault: () => void }) {
  if (current && current.bookable) {
    e?.preventDefault();
    window.dispatchEvent(new CustomEvent(EXPERIENCE_BOOK_EVENT));
    return;
  }
  prefillBooking();
}
