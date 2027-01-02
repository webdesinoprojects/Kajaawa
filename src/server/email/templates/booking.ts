import "server-only";
import { travellersLabel } from "@/features/bookings/travellers";
import { cabsText, itemName, type CabBookingDetails } from "@/features/bookings/bookings.schema";
import { siteConfig } from "@/config/site";
import type { EmailMessage } from "../send-email";
import { ACCOUNT_PATHS, loginPath } from "@/config/account";
import { FOOTER, formatDay, formatReceived, linkRow, phoneLinks, renderEmail, row, siteLink, type Row } from "./layout";

/**
 * The booking emails (BOOKING_AND_PAYMENT.md 7c, phase 3), sent by the job worker once a
 * booking is confirmed. Decided 8 Dec 2026: one customer email covers both "payment
 * received" and "booking confirmed"; the office gets its own. Since 1 Jan 2027 the customer's
 * says the payment is received and the booking is being processed (client request, 31 Dec 2026).
 */

/** What both emails need: the saved booking (its snapshot included). */
export type BookingEmailData = {
  ref: string;
  details: CabBookingDetails;
  pickupDate: string;
  pickupTime: string;
  fromPlace: string;
  toPlace: string;
  total: number;
  payNow: number;
  balance: number;
  name: string;
  email: string;
  phone: string;
  pickupAddress: string;
  dropAddress: string | null;
  flight: string | null;
  notes: string | null;
  /** Null for a booking that never got confirmed (paid after its cab was gone). */
  confirmedAt: Date | null;
  /** When the customer asked in My bookings to cancel, and why (if they said). */
  cancelRequestedAt?: Date | null;
  cancelRequestReason?: string | null;
};

/** A payment that needs the office (BOOKING_AND_PAYMENT.md 7d, phase 3). */
export type ProblemPayment = {
  cfPaymentId: string;
  amount: number;
  method: string | null;
  paidAt: Date | null;
  problem: string | null;
};

/** The office's numbers, for the customer email. */
export type OfficeContact = { phone: string; whatsapp: string; email: string };

const inr = (n: number) => `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(n)}`;

/** "09:00" → "9:00 AM"; "" (experiences have no time) → "". */
function clock12(time: string): string {
  if (!/^\d{2}:\d{2}$/.test(time)) return "";
  const [h = 0, m = 0] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

const when = (date: string, time: string) => (clock12(time) ? `${formatDay(date)}, ${clock12(time)}` : formatDay(date));

/** What was booked, as a title: the experience, the package, or the route. */
const titleOf = (b: BookingEmailData) => b.details.tour?.title ?? b.details.experience?.title ?? b.details.package?.title ?? `${b.fromPlace} → ${b.toPlace}`;


/** The trip rows both emails share. */
function tripRows(b: BookingEmailData): Row[] {
  const d = b.details;
  if (d.tour) {
    const t = d.tour;
    return [
      row("Booking ref", b.ref),
      row("Tour", t.title),
      ...(t.duration ? [row("Duration", t.duration)] : []),
      ...(t.tier ? [row("Package type", t.tier)] : []),
      row("Start date", formatDay(b.pickupDate)),
      ...(d.travellers ? [row("Travellers", travellersLabel(d.travellers))] : []),
    ];
  }
  if (d.experience) {
    const e = d.experience;
    return [
      row("Booking ref", b.ref),
      row("Experience", e.title),
      row("Package", e.packageName),
      row("Date", formatDay(b.pickupDate)),
      row("People", String(e.people)),
      ...(e.cabs ? [row("Cabs", cabsText(e.cabs))] : []),
    ];
  }
  return [
    row("Booking ref", b.ref),
    row("Trip", d.label),
    ...(d.package ? [row("Package", d.package.title)] : []),
    ...(d.travellers ? [row("Travellers", travellersLabel(d.travellers))] : []),
    row("Route", `${b.fromPlace} → ${b.toPlace}`),
    row("Pickup", when(b.pickupDate, b.pickupTime)),
    ...(d.return ? [row("Return", when(d.return.date, d.return.time))] : []),
    ...(d.vehicle ? [row("Cab", `${d.vehicle.name} (${d.vehicle.seats} seats)`)] : []),
    row("Pickup address", b.pickupAddress),
    ...(b.dropAddress ? [row("Drop address", b.dropAddress)] : []),
    ...(b.flight ? [row("Flight", b.flight)] : []),
  ];
}

function moneyRows(b: BookingEmailData, balanceLabel: string): Row[] {
  return [
    row("Fare", b.details.fareNote ? `${inr(b.total)} (${b.details.fareNote})` : inr(b.total)),
    row("Paid online", inr(b.payNow)),
    ...(b.balance > 0 ? [row(balanceLabel, inr(b.balance))] : []),
  ];
}

/** The customer email's heading and the start of its subject, in the client's words (31 Dec 2026). */
const PAYMENT_RECEIVED = "Payment Received – Your Booking Is Being Processed";

/** To the customer, once the payment made the booking: what was paid and what was booked. */
export function bookingConfirmedEmail(b: BookingEmailData, office: OfficeContact): EmailMessage {
  const d = b.details;
  const call = phoneLinks(office.phone);
  const chat = phoneLinks(office.whatsapp);
  const extras = [
    d.extraKm > 0 ? `${inr(d.extraKm)} per extra km` : "",
    d.extraHour > 0 ? `${inr(d.extraHour)} per extra hour` : "",
  ].filter(Boolean);

  const rows: Row[] = [
    ...tripRows(b),
    ...moneyRows(b, d.tour ? "Balance, to pay before the trip" : "To pay the driver"),
    ...(extras.length ? [row("Extra charges", `${extras.join(", ")}, paid to the driver if used`)] : []),
    ...(d.experience || d.tour || !d.freeCancelHours ? [] : [row("Free cancellation", `Up to ${d.freeCancelHours} hours before pickup. Ask to cancel in My bookings, or call us.`)]),
    linkRow("Call us", office.phone, call.tel),
    linkRow("WhatsApp", office.whatsapp, chat.whatsapp),
    // Booking needs no email code since 18 Dec 2026: this is where the customer learns how to
    // see it again (logging in with this email; the login page then opens this booking).
    linkRow("My bookings", `See this booking anytime: log in with ${b.email}`, siteLink(loginPath(`${ACCOUNT_PATHS.booking}${b.ref}/`))),
  ];

  const paid = b.balance > 0 ? `we received your advance of ${inr(b.payNow)}.` : `we received your payment of ${inr(b.payNow)}.`;
  const { html, text } = renderEmail({
    heading: PAYMENT_RECEIVED,
    intro: d.tour
      ? `Hi ${b.name}, ${paid} Your booking for ${d.tour.title}${d.tour.tier ? ` (${d.tour.tier})` : ""}, starting ${formatDay(b.pickupDate)}, for ${d.tour.people} ${d.tour.people === 1 ? "person" : "people"} is being processed.${b.balance > 0 ? " Our team will contact you about the balance and the trip details." : ""}`
      : d.experience
      ? `Hi ${b.name}, ${paid} Your booking for ${d.experience.title} (${d.experience.packageName}) on ${formatDay(b.pickupDate)} for ${d.experience.people} ${d.experience.people === 1 ? "person" : "people"} is being processed.${b.balance > 0 ? " Our team will contact you about the balance and the trip details." : ""}`
      : d.package
        ? `Hi ${b.name}, ${paid} Your booking for the ${d.package.title} package with a ${itemName(d)}, starting ${formatDay(b.pickupDate)}, is being processed.`
        : `Hi ${b.name}, ${paid} Your booking for a ${itemName(d)} from ${b.fromPlace} to ${b.toPlace} on ${formatDay(b.pickupDate)} is being processed.`,
    rows,
    footer: `Please quote ${b.ref} when you call or WhatsApp us. ${siteConfig.name}, ${siteConfig.url.replace(/^https?:\/\//, "")}`,
  });

  return { subject: `${PAYMENT_RECEIVED}: ${b.ref}, ${titleOf(b)}, ${formatDay(b.pickupDate)}`, html, text };
}

/** To the office: a new paid booking to assign a driver to. */
export function newBookingOfficeEmail(b: BookingEmailData): EmailMessage {
  const phone = phoneLinks(b.phone);
  const rows: Row[] = [
    ...tripRows(b),
    row("Customer", b.name),
    linkRow("Phone", `+91 ${b.phone}`, phone.tel),
    linkRow("WhatsApp", "Open chat", phone.whatsapp),
    linkRow("Email", b.email, `mailto:${b.email}`),
    ...(b.notes ? [row("Notes", b.notes)] : []),
    ...moneyRows(b, b.details.tour || b.details.experience ? "Balance to collect" : "Driver collects"),
    ...(b.confirmedAt ? [row("Confirmed", formatReceived(b.confirmedAt))] : []),
  ];

  const { html, text } = renderEmail({
    heading: "New booking",
    intro: b.details.tour
      ? `${b.name} booked ${b.details.tour.title}${b.details.tour.tier ? ` (${b.details.tour.tier})` : ""}, starting ${formatDay(b.pickupDate)}, ${b.details.tour.people} ${b.details.tour.people === 1 ? "person" : "people"}. Paid an advance of ${inr(b.payNow)} online; ${inr(b.balance)} is still to collect. Please arrange the tour and contact the customer.`
      : b.details.experience
      ? `${b.name} booked ${b.details.experience.title} (${b.details.experience.packageName}) for ${formatDay(b.pickupDate)}, ${b.details.experience.people} ${b.details.experience.people === 1 ? "person" : "people"}. ${
          // A tour paid with an advance (each tour's own setting since 18 Dec 2026).
          b.balance > 0 ? `Paid an advance of ${inr(b.payNow)} online; ${inr(b.balance)} is still to collect. Please arrange it and contact the customer.` : `Paid ${inr(b.payNow)} online, in full. Please arrange it.`
        }`
      : `${b.name} booked ${b.details.package ? `the ${b.details.package.title} package with a ${itemName(b.details)}` : `a ${itemName(b.details)} from ${b.fromPlace} to ${b.toPlace}`} for ${when(b.pickupDate, b.pickupTime)}. Paid ${inr(b.payNow)} online. Please assign a driver.`,
    rows,
    footer: FOOTER,
  });

  return { subject: `New booking ${b.ref}: ${titleOf(b)}, ${formatDay(b.pickupDate)} – ${b.name}`, html, text };
}

// ---- Payments that need the office (decided 8 Dec 2026) ------------------------

function paymentRows(p: ProblemPayment): Row[] {
  return [
    row("Amount", inr(p.amount)),
    row("Cashfree payment id", p.cfPaymentId),
    ...(p.method ? [row("Paid by", p.method.replace(/_/g, " "))] : []),
    ...(p.paidAt ? [row("Paid", formatReceived(p.paidAt))] : []),
  ];
}

function customerRows(b: BookingEmailData): Row[] {
  const phone = phoneLinks(b.phone);
  return [row("Customer", b.name), linkRow("Phone", `+91 ${b.phone}`, phone.tel), linkRow("WhatsApp", "Open chat", phone.whatsapp), linkRow("Email", b.email, `mailto:${b.email}`)];
}

function officeRows(office: OfficeContact): Row[] {
  return [linkRow("Call us", office.phone, phoneLinks(office.phone).tel), linkRow("WhatsApp", office.whatsapp, phoneLinks(office.whatsapp).whatsapp)];
}

/** To the office: paid after the hold ended, and the cab is gone. */
export function paymentLateOfficeEmail(b: BookingEmailData, p: ProblemPayment): EmailMessage {
  const { html, text } = renderEmail({
    heading: "Paid, but the cab is gone",
    intro: `${b.name} paid ${inr(p.amount)} for ${b.ref} after the booking's hold ended, and the cab was booked by someone else meanwhile. The booking is NOT confirmed. Please call the customer: offer another cab, or refund the payment in the Cashfree dashboard.`,
    rows: [...paymentRows(p), ...tripRows(b), ...customerRows(b)],
    footer: FOOTER,
  });
  return { subject: `Action needed: ${b.ref} paid ${inr(p.amount)} but the cab is gone – ${b.name}`, html, text };
}

/** To the customer: we have the money, the cab is gone, we'll call. */
export function paymentLateCustomerEmail(b: BookingEmailData, p: ProblemPayment, office: OfficeContact): EmailMessage {
  const { html, text } = renderEmail({
    heading: "We received your payment",
    intro: `Hi ${b.name}, we received your payment of ${inr(p.amount)} for ${b.ref}. The ${itemName(b.details) || "cab"} you chose was booked by someone else at the same moment. Our team will call you shortly to arrange another cab or refund you in full.`,
    rows: [row("Booking ref", b.ref), ...paymentRows(p), row("Booking", titleOf(b)), row("Date", when(b.pickupDate, b.pickupTime)), ...officeRows(office)],
    footer: `Please quote ${b.ref} when you call or WhatsApp us. ${siteConfig.name}`,
  });
  return { subject: `Payment received for ${b.ref}: we'll call you`, html, text };
}

/** To the office: a booking was paid twice. */
export function paymentExtraOfficeEmail(b: BookingEmailData, extra: ProblemPayment): EmailMessage {
  const { html, text } = renderEmail({
    heading: "Paid twice: refund the extra payment",
    intro: `${b.ref} was paid twice. The booking is confirmed by the first payment. Please refund this second payment of ${inr(extra.amount)} in the Cashfree dashboard.`,
    rows: [...paymentRows(extra), ...tripRows(b), ...customerRows(b)],
    footer: FOOTER,
  });
  return { subject: `Action needed: refund ${inr(extra.amount)} on ${b.ref} (paid twice) – ${b.name}`, html, text };
}

/** To the customer: two payments, the booking stands, the extra one will be refunded. */
export function paymentExtraCustomerEmail(b: BookingEmailData, extra: ProblemPayment, office: OfficeContact): EmailMessage {
  const { html, text } = renderEmail({
    heading: "We received two payments",
    intro: `Hi ${b.name}, we received two payments for ${b.ref}. Your booking is confirmed, and we'll refund the extra ${inr(extra.amount)} to you.`,
    rows: [row("Booking ref", b.ref), row("Extra payment", inr(extra.amount)), row("Cashfree payment id", extra.cfPaymentId), row("Booking", titleOf(b)), row("Date", when(b.pickupDate, b.pickupTime)), ...officeRows(office)],
    footer: `Please quote ${b.ref} when you call or WhatsApp us. ${siteConfig.name}`,
  });
  return { subject: `Extra payment for ${b.ref} will be refunded`, html, text };
}

/** To the office: the customer asks to cancel (26 Dec 2026). Nothing is cancelled until the office does it. */
export function cancelRequestOfficeEmail(b: BookingEmailData): EmailMessage {
  const d = b.details;
  const { html, text } = renderEmail({
    heading: "Cancel request",
    intro: `${b.name} asks to cancel booking ${b.ref} (${titleOf(b)}, ${when(b.pickupDate, b.pickupTime)}). It is NOT cancelled yet: the booking is still confirmed until you cancel it. Open it in the admin, under Bookings, to cancel it or keep it, and tell the customer. A refund, if any, is made in the Cashfree dashboard.`,
    rows: [
      row("Reason", b.cancelRequestReason || "Not given"),
      ...(b.cancelRequestedAt ? [row("Asked", formatReceived(b.cancelRequestedAt))] : []),
      ...customerRows(b),
      ...tripRows(b),
      ...moneyRows(b, "Balance, not paid yet"),
      ...(d.tour || d.experience || !d.freeCancelHours ? [] : [row("Free cancellation", `Up to ${d.freeCancelHours} hours before pickup`)]),
    ],
    footer: FOOTER,
  });
  return { subject: `Cancel request ${b.ref}: ${titleOf(b)}, ${formatDay(b.pickupDate)} – ${b.name}`, html, text };
}

/** To the office: a payment to look at (amount doesn't match, booking cancelled). */
export function paymentCheckOfficeEmail(b: BookingEmailData, p: ProblemPayment): EmailMessage {
  const { html, text } = renderEmail({
    heading: "A payment needs checking",
    intro: p.problem ?? `A payment for ${b.ref} needs checking.`,
    rows: [...paymentRows(p), ...tripRows(b), ...customerRows(b)],
    footer: FOOTER,
  });
  return { subject: `Action needed: check the payment on ${b.ref} – ${b.name}`, html, text };
}
