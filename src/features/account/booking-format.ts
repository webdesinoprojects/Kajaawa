/**
 * Formatting shared by My bookings and a booking's page (browser side). Dates are stored
 * as India-time text ("2026-12-11", "09:00"), so they're shown without any time zone shift.
 */
import { formatInr } from "@/features/experiences/format";
import type { AccountBookingCard } from "./account-bookings.types";

export const STATUS: Record<AccountBookingCard["status"], { label: string; dot: string }> = {
  waiting: { label: "Waiting for payment", dot: "bg-moss/60" },
  confirmed: { label: "Confirmed", dot: "bg-jade shadow-[0_0_0_3px_rgb(11_160_85/0.18)]" },
  completed: { label: "Completed", dot: "bg-river" },
  cancelled: { label: "Cancelled", dot: "bg-moss/40" },
};

const dayFormat = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const formatDay = (iso: string) => dayFormat.format(new Date(`${iso}T00:00:00Z`));

/** A moment (ISO) as an India-time clock: "12:02 pm". */
const clockFormat = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
export const formatClock = (iso: string) => clockFormat.format(new Date(iso));

/** A moment (ISO) in India time: "10 Dec 2026, 11:47 am". */
const momentFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
export const formatMoment = (iso: string) => momentFormat.format(new Date(iso));

/** "09:00" → "9:00 AM"; "" (no time) → "". */
export function time12(time: string): string {
  if (!/^\d{2}:\d{2}$/.test(time)) return "";
  const [h = 0, m = 0] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** "Fri, 11 Dec 2026, 9:00 AM – Mon, 14 Dec 2026". */
export const whenText = (b: Pick<AccountBookingCard, "date" | "time" | "endDate">) =>
  [formatDay(b.date), time12(b.time)].filter(Boolean).join(", ") + (b.endDate ? ` – ${formatDay(b.endDate)}` : "");

/** Where the balance is paid. */
export const balanceWhere = (kind: AccountBookingCard["kind"]) => (kind === "tour" ? "before the trip" : kind === "experience" ? "on the day" : "to the driver");

/** What is left to pay and to whom, in a few words. */
export function moneyLine(b: AccountBookingCard): string {
  if (b.status === "waiting") return `${formatInr(b.payNow)} to pay to confirm`;
  if (!b.paid) return formatInr(b.total);
  if (!b.balance) return `${formatInr(b.paid)} paid in full`;
  return `${formatInr(b.paid)} paid · ${formatInr(b.balance)} ${balanceWhere(b.kind)}`;
}
