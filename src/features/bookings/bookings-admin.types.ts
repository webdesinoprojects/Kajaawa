import type { BookedTravellers } from "./travellers";
/**
 * The admin's view of bookings (BOOKING_AND_PAYMENT.md 7e). Shared types, safe for the
 * browser. Dates are ISO strings.
 */

/**
 * The list's tabs. Decided 9 Dec 2026: the list opens on "upcoming".
 * - upcoming: confirmed, until the trip's last day is over (running trips too), earliest pickup first
 * - attention: a payment problem not yet handled, an email that failed all its tries, or a cancel request
 * - waiting: unpaid and still holding its cab
 * - completed, expired (incl. unpaid past the hold), cancelled, all
 */
export const BOOKING_TABS = ["upcoming", "attention", "waiting", "completed", "expired", "cancelled"] as const;
export type BookingTab = (typeof BOOKING_TABS)[number];

export const BOOKING_TAB_LABELS: Record<BookingTab | "all", string> = {
  upcoming: "Upcoming",
  attention: "Needs attention",
  waiting: "Waiting for payment",
  completed: "Completed",
  expired: "Expired",
  cancelled: "Cancelled",
  all: "All",
};

export type BookingStatus = "pending_payment" | "confirmed" | "completed" | "expired" | "cancelled";

export type AdminBookingRow = {
  ref: string;
  status: BookingStatus;
  /** "Outstation One Way Trip". */
  label: string;
  /** What to call it in lists: the route, the package or the experience. */
  title: string;
  from: string;
  to: string;
  /** YYYY-MM-DD and HH:MM, India time. */
  pickupDate: string;
  pickupTime: string;
  vehicle: string;
  name: string;
  phone: string;
  total: number;
  payNow: number;
  /** Something for the office to act on (see the "attention" tab). */
  needsAttention: boolean;
  createdAt: string;
};

export type AdminPayment = {
  cfPaymentId: string;
  status: "pending" | "success" | "failed" | "user_dropped" | "cancelled";
  providerStatus: string;
  amount: number;
  currency: string;
  method: string | null;
  bankReference: string | null;
  message: string | null;
  paidAt: string | null;
  /** True for the payment that confirmed the booking. */
  confirmedBooking: boolean;
  problemKind: "late_cab_gone" | "extra_payment" | "amount_mismatch" | "cancelled_booking" | null;
  problem: string | null;
  handled: { at: string; by: string | null; note: string | null } | null;
  createdAt: string;
};

export type AdminEmail = {
  type: string;
  status: "pending" | "sent" | "failed" | "skipped";
  recipient: string;
  attempts: number;
  lastError: string | null;
  sentAt: string | null;
  updatedAt: string;
};

export type AdminBooking = AdminBookingRow & {
  /** Internal id (History entries point to it). */
  id: string;
  /** Send back with an action, so a change made by someone else in between is noticed (409). */
  version: string;
  kind: string;
  payMode: "part" | "full";
  balance: number;
  email: string;
  pickupAddress: string;
  dropAddress: string | null;
  flight: string | null;
  notes: string | null;
  adminNote: string | null;
  statusNote: string | null;
  /**
   * The customer account that made the booking (CUSTOMER_ACCOUNTS.md, Phase 7): view only.
   * Null for a guest booking not yet joined to an account.
   */
  account: {
    email: string;
    /** The customer's own name and phone ("My details"); may differ from the booking's traveller. */
    name: string | null;
    phone: string | null;
    since: string;
    lastLoginAt: string | null;
    /** How many bookings the account has. */
    bookings: number;
  } | null;
  /** The trip as it was sold (route, cab, days, fare lines). */
  details: {
    service: string;
    return: { date: string; time: string } | null;
    days: string[];
    area: string;
    /** Absent for experiences. */
    vehicle: { key: string; name: string; category: string; seats: number } | null;
    fare: number;
    fareNote: string | null;
    km: number;
    hours: number | null;
    extraKm: number;
    extraHour: number;
    partPercent: number;
    freeCancelHours: number;
    package: { slug: string; title: string; days: number; nights: number } | null;
    travellers: BookedTravellers | null;
    experience: { slug: string; title: string; packageName: string; people: number; lines: { label: string; qty: number; amount: number }[]; cabs: { count: number; seats: number; models?: string } | null; stock: { name: string; qty: number; nights: number } | null } | null;
    tour: { slug: string; title: string; duration: string | null; tier: string; unitPrice: number; people: number } | null;
  };
  holdUntil: string;
  confirmedAt: string | null;
  cancelledAt: string | null;
  /** The customer asked in My bookings to cancel; the office decides. Null: not asked, or kept. */
  cancelRequest: { at: string; reason: string | null } | null;
  cfOrderId: string | null;
  updatedAt: string;
  payments: AdminPayment[];
  emails: AdminEmail[];
};
