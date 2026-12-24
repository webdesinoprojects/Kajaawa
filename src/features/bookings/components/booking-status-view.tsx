"use client";

/**
 * The return page `/booking/<ref>/` (BOOKING_AND_PAYMENT.md 7d, phase 5): where Cashfree
 * sends the customer after paying. It only reads the status from our server
 * (`GET /api/bookings/<ref>/status/?check=1`); it never confirms anything itself. Only
 * Cashfree's signed webhook, or the server asking Cashfree, confirms a booking.
 *
 * While the booking waits for payment it asks again every few seconds (the webhook can be
 * a moment behind the customer), then less often, and stops after 10 minutes.
 * Shows the status and the trip only, no personal details (decided 8 Dec 2026).
 */
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { formatInr } from "@/features/experiences/format";
import { CheckIcon, ClockIcon, PhoneIcon } from "@/ui/icons";

type Status = {
  ref: string;
  status: "waiting_payment" | "confirmed" | "completed" | "expired" | "cancelled";
  paymentReceived: boolean;
  payBy: string | null;
  trip: { label: string; packageTitle: string | null; experienceTitle: string | null; tourTitle: string | null; people: number | null; from: string; to: string; pickupDate: string; pickupTime: string; returnDate: string | null; returnTime: string | null; vehicle: string };
  total: number;
  payNow: number;
  balance: number;
};

type State = { kind: "loading" } | { kind: "missing" } | { kind: "offline" } | { kind: "ok"; booking: Status };

const STOP_AFTER_MS = 10 * 60_000;

/** "2026-12-22", "09:00" → "Tue, 22 Dec 2026, 9:00 AM". */
function when(date: string, time: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const parts = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).formatToParts(new Date(Date.UTC(y!, m! - 1, d!)));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  const day = `${part("weekday")}, ${part("day")} ${part("month")} ${part("year")}`;
  if (!/^\d{2}:\d{2}$/.test(time)) return day; // experiences have a date only
  const [h = 0, min = 0] = time.split(":").map(Number);
  return `${day}, ${h % 12 || 12}:${String(min).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

const clockTime = (iso: string) => new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso));

export function BookingStatusView({ phone }: { phone: string }) {
  const { ref } = useParams<{ ref: string }>();
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const started = Date.now();

    const ask = async () => {
      try {
        const res = await fetch(`/api/bookings/${encodeURIComponent(ref)}/status/?check=1`, { cache: "no-store" });
        if (stopped) return;
        if (res.status === 404) return setState({ kind: "missing" });
        const json = (await res.json()) as { ok: boolean; data?: Status };
        if (!json.ok || !json.data) throw new Error("bad reply");
        setState({ kind: "ok", booking: json.data });
        if (json.data.status !== "waiting_payment") return; // final: stop asking
      } catch {
        if (stopped) return;
        setState((s) => (s.kind === "ok" ? s : { kind: "offline" }));
      }
      const age = Date.now() - started;
      if (age < STOP_AFTER_MS) timer = setTimeout(ask, age < 60_000 ? 3_000 : 10_000);
    };
    void ask();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [ref]);

  const tel = `tel:${phone.replace(/[^0-9+]/g, "")}`;

  if (state.kind === "loading") return <Panel tone="wait" title="Checking your payment…" text="This takes a few seconds." />;
  if (state.kind === "missing")
    return <Panel tone="bad" title="We couldn't find this booking" text={`Please check the booking reference, or call us on ${phone}.`} tel={tel} phone={phone} />;
  if (state.kind === "offline")
    return <Panel tone="bad" title="We couldn't check your booking" text="Please check your connection and reload this page. If you paid, your booking is safe: the confirmation comes by email." tel={tel} phone={phone} />;

  const b = state.booking;
  const trip = <TripCard booking={b} />;
  // Paid, but the office has to look at it (e.g. the amount didn't match): never "waiting for
  // your payment", which reads as if the money was lost and invites paying twice.
  const cabGone = b.status === "expired" && !b.trip.experienceTitle && !b.trip.tourTitle;
  if (b.paymentReceived && (b.status === "waiting_payment" || (b.status === "expired" && !cabGone))) {
    return (
      <Panel tone="wait" title="We received your payment" text={`Please don't pay again. We're confirming your booking, and our team will contact you if anything is needed. Your reference is ${b.ref}.`} tel={tel} phone={phone}>
        {trip}
      </Panel>
    );
  }
  switch (b.status) {
    case "confirmed":
    case "completed":
      return (
        <Panel tone="good" title={b.trip.tourTitle ? "Your tour is booked" : b.trip.experienceTitle ? "Your experience is booked" : b.trip.packageTitle ? "Your package is booked" : "Your cab is booked"} text={`Booking ${b.ref} is confirmed. We've emailed you the details. To see it again anytime, open My bookings and log in with the email you booked with.`}>
          {trip}
        </Panel>
      );
    case "waiting_payment":
      return (
        <Panel
          tone="wait"
          title="Waiting for your payment"
          text={`If you've just paid, this page updates in a few seconds.${b.payBy ? ` Your ${b.trip.tourTitle || b.trip.experienceTitle ? "booking" : "cab"} is held until ${clockTime(b.payBy)}.` : ""}`}
          tel={tel}
          phone={phone}
        >
          {trip}
        </Panel>
      );
    case "expired":
      return b.paymentReceived ? (
        <Panel tone="wait" title="We received your payment" text={`The cab you chose was booked by someone else at the same moment. Our team will call you shortly to arrange another cab or refund you in full. Your reference is ${b.ref}.`} tel={tel} phone={phone}>
          {trip}
        </Panel>
      ) : (
        <Panel tone="bad" title="This booking wasn't paid in time" text="The cab was released. You can search again and book a new one." tel={tel} phone={phone} again>
          {trip}
        </Panel>
      );
    case "cancelled":
      return (
        <Panel tone="bad" title="This booking was cancelled" text={`Questions about ${b.ref}? Call us.`} tel={tel} phone={phone}>
          {trip}
        </Panel>
      );
  }
}

function Panel({ tone, title, text, tel, phone, again, children }: { tone: "good" | "wait" | "bad"; title: string; text: string; tel?: string; phone?: string; again?: boolean; children?: React.ReactNode }) {
  const badge = tone === "good" ? "bg-jade text-river-deep" : tone === "wait" ? "bg-cloud text-river" : "bg-alert/10 text-alert";
  return (
    <section aria-live="polite" className="flex flex-col gap-6">
      <div className="flex flex-col items-start gap-4 rounded-2xl bg-fog p-6 md:p-8">
        <span className={`grid size-11 place-items-center rounded-full text-[1.2rem] ${badge}`}>{tone === "good" ? <CheckIcon /> : <ClockIcon />}</span>
        <h1 className="font-display text-[1.6rem] leading-tight font-bold tracking-[-0.02em] md:text-[2rem]">{title}</h1>
        <p className="max-w-[60ch] leading-relaxed text-ink/80">{text}</p>
        {tel || again ? (
          <p className="flex flex-wrap gap-3">
            {again ? (
              <Link href="/cars/" className="inline-flex items-center rounded-full bg-mandarin px-5 py-3 font-display font-semibold text-ink transition-transform hover:-translate-y-px">
                Search cabs again
              </Link>
            ) : null}
            {tel ? (
              <a href={tel} className="inline-flex items-center gap-2.5 rounded-full bg-ink px-5 py-3 font-display font-semibold text-fog transition-transform hover:-translate-y-px">
                <PhoneIcon />
                Call {phone}
              </a>
            ) : null}
          </p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function TripCard({ booking: b }: { booking: Status }) {
  const t = b.trip;
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5 rounded-2xl border border-ink/10 p-6 text-[0.95rem]">
      <dt className="text-moss">Booking ref</dt>
      <dd className="font-mono font-semibold">{b.ref}</dd>
      {t.tourTitle ? (
        <>
          <dt className="text-moss">Tour</dt>
          <dd>{t.tourTitle}</dd>
          {t.vehicle ? (
            <>
              <dt className="text-moss">Package type</dt>
              <dd>{t.vehicle}</dd>
            </>
          ) : null}
          <dt className="text-moss">Travellers</dt>
          <dd>{t.people}</dd>
          <dt className="text-moss">Start date</dt>
          <dd>{when(t.pickupDate, t.pickupTime)}</dd>
        </>
      ) : t.experienceTitle ? (
        <>
          <dt className="text-moss">Experience</dt>
          <dd>{t.experienceTitle}</dd>
          <dt className="text-moss">Package</dt>
          <dd>{t.vehicle}</dd>
          <dt className="text-moss">People</dt>
          <dd>{t.people}</dd>
          <dt className="text-moss">Date</dt>
          <dd>{when(t.pickupDate, t.pickupTime)}</dd>
        </>
      ) : (
        <>
      <dt className="text-moss">Trip</dt>
      <dd>{t.label}</dd>
      {t.packageTitle ? (
        <>
          <dt className="text-moss">Package</dt>
          <dd>{t.packageTitle}</dd>
        </>
      ) : null}
      <dt className="text-moss">Route</dt>
      <dd>
        {t.from} → {t.to}
      </dd>
      <dt className="text-moss">Pickup</dt>
      <dd>{when(t.pickupDate, t.pickupTime)}</dd>
      {t.returnDate && t.returnTime ? (
        <>
          <dt className="text-moss">Return</dt>
          <dd>{when(t.returnDate, t.returnTime)}</dd>
        </>
      ) : null}
      <dt className="text-moss">Cab</dt>
      <dd>{/similar/i.test(t.vehicle) ? t.vehicle : `${t.vehicle} or similar`}</dd>
        </>
      )}
      <dt className="text-moss">Fare</dt>
      <dd className="font-mono tabular-nums">{formatInr(b.total)}</dd>
      <dt className="text-moss">{b.status === "confirmed" || b.status === "completed" ? "Paid online" : "To pay online"}</dt>
      <dd className="font-mono font-semibold tabular-nums">{formatInr(b.payNow)}</dd>
      {b.balance > 0 ? (
        <>
          <dt className="text-moss">{b.trip.tourTitle ? "Balance, before the trip" : "To the driver"}</dt>
          <dd className="font-mono tabular-nums">{formatInr(b.balance)}</dd>
        </>
      ) : null}
    </dl>
  );
}
