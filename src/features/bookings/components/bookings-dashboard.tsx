import Link from "next/link";
import { ADMIN_PATHS } from "@/config/admin";
import { formatIsoDay } from "@/features/admin-shell/format";
import { ArrowRightIcon } from "@/ui/icons";
import type { BookingPickup, BookingsSummary } from "../server/bookings-admin.service";
import { time12 } from "./booking-status-pill";

/**
 * The Dashboard's bookings part (BOOKING_AND_PAYMENT.md 7e, phase 4): today's and
 * tomorrow's pickups (India time) with the first few listed, bookings waiting for payment,
 * and those needing attention (red when there are any).
 */
export function BookingsDashboard({ summary: s }: { summary: BookingsSummary }) {
  const base = ADMIN_PATHS.bookings;
  return (
    <section aria-labelledby="bookings-today" className="mt-10">
      <h2 id="bookings-today" className="font-display text-[1.15rem] font-semibold">
        Bookings
      </h2>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Pickups title="Pickups today" day={s.today} empty="No pickups today." />
        <Pickups title="Pickups tomorrow" day={s.tomorrow} empty="No pickups tomorrow yet." />
      </div>
      <ul className="mt-4 grid gap-4 sm:grid-cols-2">
        <Tile href={`${base}?status=attention`} label="Needs attention" count={s.attention} note={s.attention ? "Payment problems or emails that couldn't be sent" : "Nothing to sort out"} alert={s.attention > 0} />
        <Tile href={`${base}?status=waiting`} label="Waiting for payment" count={s.waiting} note={s.waiting ? "Customers on the payment page right now" : "Nobody is paying right now"} />
      </ul>
    </section>
  );
}

function Pickups({ title, day, empty }: { title: string; day: BookingsSummary["today"]; empty: string }) {
  const more = day.count - day.next.length;
  return (
    <div className="rounded-2xl border border-ink/10 bg-white p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[0.95rem] font-medium">{title}</h3>
        <span className="text-[0.85rem] text-moss">{formatIsoDay(day.date)}</span>
      </div>
      <p className="mt-4 flex items-baseline gap-3">
        <span className="font-display text-[2.6rem] leading-none font-bold tracking-[-0.04em] tabular-nums">{day.count}</span>
        <span className="text-moss">{day.count === 1 ? "cab" : "cabs"}</span>
      </p>
      {day.next.length ? (
        <ul className="mt-4 flex flex-col divide-y divide-ink/10 border-t border-ink/10">
          {day.next.map((p) => (
            <PickupRow key={p.ref} p={p} />
          ))}
        </ul>
      ) : (
        <p className="mt-4 border-t border-ink/10 pt-3 text-[0.9rem] text-moss">{empty}</p>
      )}
      {more > 0 ? (
        <Link href={ADMIN_PATHS.bookings} className="mt-3 inline-flex items-center gap-1 text-[0.88rem] font-medium text-river hover:underline">
          {more} more in Upcoming <ArrowRightIcon />
        </Link>
      ) : null}
    </div>
  );
}

function PickupRow({ p }: { p: BookingPickup }) {
  return (
    <li>
      <Link href={`${ADMIN_PATHS.bookings}${p.ref}/`} className="flex items-baseline gap-3 py-2.5 text-[0.9rem] hover:text-river">
        <span className="w-[4.75rem] shrink-0 font-mono text-[0.85rem] whitespace-nowrap tabular-nums">{time12(p.time) || "All day"}</span>
        <span className="min-w-0 flex-1">
          {p.title}
          <span className="block truncate text-[0.82rem] text-moss">
            {p.vehicle} · {p.name}
          </span>
        </span>
      </Link>
    </li>
  );
}

function Tile({ href, label, count, note, alert }: { href: string; label: string; count: number; note: string; alert?: boolean }) {
  return (
    <li className={`group relative rounded-2xl border bg-white p-5 transition-[border-color,translate] hover:-translate-y-0.5 ${alert ? "border-alert/40 hover:border-alert/70" : "border-ink/10 hover:border-ink/25"}`}>
      <Link href={href} className="text-[0.95rem] font-medium after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:rounded-2xl focus-visible:after:outline-2 focus-visible:after:outline-mandarin">
        {label}
      </Link>
      <p className="mt-3 flex items-baseline gap-3">
        <span className={`font-display text-[2rem] leading-none font-bold tracking-[-0.04em] tabular-nums ${alert ? "text-alert" : ""}`}>{count}</span>
        <span className="text-[0.88rem] text-moss">{note}</span>
      </p>
      <ArrowRightIcon className="absolute top-5 right-5 text-river opacity-0 transition-opacity group-hover:opacity-100" />
    </li>
  );
}
