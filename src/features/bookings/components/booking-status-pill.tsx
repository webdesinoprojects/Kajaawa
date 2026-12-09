import type { BookingStatus } from "../bookings-admin.types";

const LABELS: Record<BookingStatus, string> = {
  pending_payment: "Waiting for payment",
  confirmed: "Confirmed",
  completed: "Completed",
  expired: "Expired",
  cancelled: "Cancelled",
};

const DOTS: Record<BookingStatus, string> = {
  pending_payment: "bg-moss/60",
  confirmed: "bg-jade shadow-[0_0_0_3px_rgb(11_160_85/0.18)]",
  completed: "bg-river",
  expired: "bg-moss/40",
  cancelled: "bg-moss/40",
};

/** A booking's status with a coloured dot (admin lists and detail). */
export function BookingStatusPill({ status }: { status: BookingStatus }) {
  return (
    <span className={`inline-flex items-center gap-2 text-[0.85rem] whitespace-nowrap ${status === "confirmed" ? "font-medium text-ink" : "text-moss"}`}>
      <span aria-hidden="true" className={`size-2 rounded-full ${DOTS[status]}`} />
      {LABELS[status]}
    </span>
  );
}

/** A red "Needs attention" tag. */
export function AttentionTag() {
  return <span className="rounded-full bg-alert/10 px-2 py-0.5 text-[0.75rem] font-semibold whitespace-nowrap text-alert">Needs attention</span>;
}

/** "09:00" → "9:00 AM"; "" (experiences have no time) → "". */
export function time12(time: string): string {
  if (!/^\d{2}:\d{2}$/.test(time)) return "";
  const [h = 0, m = 0] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** "Wed, 9 Dec 2026, 9:30 AM", or just the day when there is no time. */
export const dayAndTime = (day: string, time: string) => (time12(time) ? `${day}, ${time12(time)}` : day);
