/**
 * A booking as the customer's own list shows it (CUSTOMER_ACCOUNTS.md, Phase 5). Shared by
 * the server and the /account/ page. Only what the customer already got in their
 * confirmation email; nothing about payments' ids or the office's notes.
 */
export type AccountBookingTab = "upcoming" | "past" | "cancelled";

export type AccountBookingCard = {
  ref: string;
  kind: "cab" | "taxi_package" | "experience" | "tour";
  tab: AccountBookingTab;
  /** "waiting" = unpaid but still held; the others as in the admin. */
  status: "waiting" | "confirmed" | "completed" | "cancelled";
  /** The tour, experience or package, or the route ("Guwahati Airport → Shillong"). */
  title: string;
  /** "Swift / Similar", "Standard", the experience's package; "" when nothing more to say. */
  item: string;
  /** "Airport Pickup", "Outstation Round Trip", "Tour", … */
  label: string;
  /** India time, "YYYY-MM-DD" and "HH:MM" ("" when there is no time, e.g. tours). */
  date: string;
  time: string;
  /** The last day of the trip, when it lasts more than a day. */
  endDate: string | null;
  /** "2 adults, 1 child" / "3 people"; null for a plain cab ride. */
  people: string | null;
  total: number;
  /** To pay online: the advance or the whole fare. */
  payNow: number;
  /** Paid online so far: `payNow` once paid, 0 while waiting for payment. */
  paid: number;
  /** Left after the online payment: to the driver, or before the trip (0 when paid in full). */
  balance: number;
  /** For a booking waiting for payment: when its hold ends (ISO). */
  holdUntil: string | null;
  /** When the customer asked to cancel (ISO), while the office hasn't decided; else null. */
  cancelRequestedAt: string | null;
};

/** One booking in full, for its page in the account (Phase 6). Only the customer's own. */
export type AccountBookingDetail = AccountBookingCard & {
  /** "pending_payment" past its hold shows as expired; expired bookings open but aren't listed. */
  expired: boolean;
  /** The contact on the booking (who travels), as typed in the form. */
  contact: { name: string; phone: string; email: string };
  /** Trip lines, ready to show: [label, value]. */
  lines: [string, string][];
  /** Experience price lines ("2 × Adult", ₹1,600). */
  priceLines: { label: string; amount: number }[];
  /** "₹4,500 + 2 extra days × ₹2,000". */
  fareNote: string | null;
  /** "₹11 per extra km, ₹150 per extra hour", paid to the driver if used. */
  extras: string | null;
  /** Hours before pickup that a cab can be cancelled free (cabs and packages); null otherwise. */
  freeCancelHours: number | null;
  /** "Cancel booking" shows: a confirmed trip still ahead (or under way), not asked for yet. */
  canRequestCancel: boolean;
  payMode: "part" | "full";
  /** Successful payments: when, how much, how (UPI / card …), Cashfree's payment id. */
  payments: { paidAt: string | null; amount: number; method: string | null; id: string }[];
  /** The office's numbers, to call or WhatsApp about this booking. */
  office: { phone: string; whatsapp: string };
};
