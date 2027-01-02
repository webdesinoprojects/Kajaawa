"use client";

/**
 * One booking's page in the account, `/account/bookings/<ref>/` (CUSTOMER_ACCOUNTS.md,
 * Phase 6): the trip, who travels, the money and payments, and how to reach the office.
 * "Pay now" opens Cashfree again for a booking still held. Read in the browser from
 * `GET /api/account/bookings/<ref>/`; logged out → the login page, coming back here.
 * "Cancel booking" (26 Dec 2026) only asks: the office is emailed and decides.
 */
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ACCOUNT_PATHS, loginPath } from "@/config/account";
import { CANCEL_REASON_MAX } from "@/features/bookings/bookings.schema";
import { startCheckout } from "@/features/bookings/start-checkout";
import { usePayBusy } from "@/features/bookings/use-checkout";
import { formatInr } from "@/features/experiences/format";
import { ArrowLeftIcon, PhoneIcon, WhatsAppIcon } from "@/ui/icons";
import type { AccountBookingDetail } from "../account-bookings.types";
import { AccountRequestError, askToCancel, fetchMyBooking, getCurrentCustomer, onAccountChange } from "../account-client";
import { balanceWhere, formatClock, formatMoment, STATUS, whenText } from "../booking-format";

const CARD = "rounded-2xl bg-white p-5 shadow-[0_12px_32px_-24px_rgb(8_44_41/0.4)] sm:p-6";
const digits = (phone: string) => {
  const d = phone.replace(/\D/g, "");
  return d.length === 10 ? `91${d}` : d;
};

export function AccountBooking() {
  const { ref } = useParams<{ ref: string }>();
  const router = useRouter();
  const [booking, setBooking] = useState<AccountBookingDetail | null>(null);
  const [problem, setProblem] = useState<"missing" | "error" | null>(null);

  useEffect(() => {
    let live = true;
    const here = `${ACCOUNT_PATHS.booking}${ref}/`;
    void getCurrentCustomer().then(async (c) => {
      if (!live) return;
      if (!c) return window.location.replace(loginPath(here));
      try {
        const b = await fetchMyBooking(ref);
        if (live) setBooking(b);
      } catch (e) {
        if (live) setProblem(e instanceof AccountRequestError && e.status === 404 ? "missing" : "error");
      }
    });
    const off = onAccountChange((c) => {
      if (!c && live) router.push("/");
    });
    return () => {
      live = false;
      off();
    };
  }, [ref, router]);

  const back = (
    <a href={ACCOUNT_PATHS.home} className="inline-flex items-center gap-2 self-start text-[0.92rem] font-medium text-river hover:text-ink">
      <ArrowLeftIcon /> My bookings
    </a>
  );

  if (problem) {
    return (
      <div className="flex flex-col gap-5">
        {back}
        <div className={CARD}>
          <h1 className="font-display text-[1.4rem] font-semibold">{problem === "missing" ? "Booking not found" : "Couldn’t load this booking"}</h1>
          <p className="mt-2 text-[0.95rem] leading-relaxed text-moss">
            {problem === "missing" ? "There’s no booking with this reference in your account. Check the reference in your confirmation email." : "Please reload the page in a moment."}
          </p>
        </div>
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="flex flex-col gap-5">
        {back}
        <div className="h-72 animate-pulse rounded-2xl bg-white/70" aria-busy />
      </div>
    );
  }

  const b = booking;
  const status = b.expired ? { label: "Not paid in time", dot: "bg-moss/40" } : STATUS[b.status];

  return (
    <div className="flex flex-col gap-5">
      {back}

      <header className={CARD}>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <span className="text-[0.8rem] font-medium tracking-wide text-moss">{b.label}</span>
          <span className={`inline-flex items-center gap-2 text-[0.85rem] whitespace-nowrap ${b.status === "confirmed" ? "font-medium text-ink" : "text-moss"}`}>
            <span aria-hidden className={`size-2 rounded-full ${status.dot}`} />
            {status.label}
          </span>
        </div>
        <h1 className="mt-2 font-display text-[1.5rem] leading-snug font-semibold sm:text-[1.8rem]">{b.title}</h1>
        {[b.item, b.people].filter(Boolean).length ? <p className="mt-1 text-[0.95rem] text-moss">{[b.item, b.people].filter(Boolean).join(" · ")}</p> : null}
        <p className="mt-3 text-[1rem]">{whenText(b)}</p>
        <p className="mt-3 text-[0.88rem] text-moss">
          Booking ref <span className="font-mono tracking-wide text-ink">{b.ref}</span>
        </p>
      </header>

      {b.status === "waiting" ? <PayNow booking={b} onUpdate={setBooking} /> : null}
      {b.expired ? (
        <p className="rounded-2xl border border-ink/10 bg-white/60 p-5 text-[0.95rem] leading-relaxed">
          This booking wasn’t paid in time, so it was released and nothing was charged. You can book again any time.
        </p>
      ) : null}

      <section className={CARD}>
        <h2 className="font-display text-[1.1rem] font-semibold">Trip</h2>
        <Rows rows={b.lines} />
      </section>

      <section className={CARD}>
        <h2 className="font-display text-[1.1rem] font-semibold">Traveller</h2>
        <Rows rows={[["Name", b.contact.name], ["Phone", `+91 ${b.contact.phone}`], ["Email", b.contact.email]]} />
      </section>

      <section className={CARD}>
        <h2 className="font-display text-[1.1rem] font-semibold">Payment</h2>
        <dl className="mt-3 grid grid-cols-[1fr_auto] gap-x-6 gap-y-2 text-[0.95rem]">
          {b.priceLines.map((l) => (
            <Money key={l.label} label={l.label} value={formatInr(l.amount)} muted />
          ))}
          <Money label={b.fareNote ? `Total (${b.fareNote})` : "Total"} value={formatInr(b.total)} strong />
          {b.paid ? <Money label="Paid online" value={formatInr(b.paid)} /> : <Money label={b.status === "waiting" ? "To pay now" : "Paid online"} value={b.status === "waiting" ? formatInr(b.payNow) : "₹0"} />}
          {b.balance ? <Money label={`Balance ${balanceWhere(b.kind)}`} value={formatInr(b.balance)} /> : null}
        </dl>
        {b.payments.length ? (
          <ul className="mt-4 flex flex-col gap-1.5 border-t border-ink/8 pt-3 text-[0.85rem] text-moss">
            {b.payments.map((p) => (
              <li key={p.id}>
                {formatInr(p.amount)} {p.method ? `by ${p.method}` : ""} {p.paidAt ? `on ${formatMoment(p.paidAt)}` : ""} · payment id <span className="font-mono whitespace-nowrap">{p.id}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {b.extras || b.freeCancelHours ? (
          <ul className="mt-4 flex flex-col gap-1 border-t border-ink/8 pt-3 text-[0.88rem] leading-relaxed text-moss">
            {b.extras ? <li>Extra charges, paid to the driver if used: {b.extras}.</li> : null}
            {b.freeCancelHours ? <li>Free cancellation up to {b.freeCancelHours} hours before pickup.</li> : null}
          </ul>
        ) : null}
      </section>

      {b.office.phone || b.canRequestCancel || b.cancelRequestedAt ? (
        <section className={CARD}>
          <h2 className="font-display text-[1.1rem] font-semibold">Need to change or cancel?</h2>
          {b.canRequestCancel || b.cancelRequestedAt ? <CancelRequest booking={b} onUpdate={setBooking} /> : null}
          {b.office.phone ? (
          <>
          <p className="mt-3 text-[0.92rem] leading-relaxed text-moss">
            {b.canRequestCancel || b.cancelRequestedAt ? "You can also call" : "Call"} or WhatsApp us and quote <span className="font-mono whitespace-nowrap text-ink">{b.ref}</span>.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a href={`tel:+${digits(b.office.phone)}`} className="inline-flex items-center gap-2 rounded-xl border border-ink/15 px-4 py-2.5 text-[0.92rem] font-medium hover:border-ink">
              <PhoneIcon /> {b.office.phone}
            </a>
            {b.office.whatsapp ? (
              <a
                href={`https://wa.me/${digits(b.office.whatsapp)}?text=${encodeURIComponent(`Hello, about my booking ${b.ref}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-ink/15 px-4 py-2.5 text-[0.92rem] font-medium hover:border-ink"
              >
                <WhatsAppIcon /> WhatsApp
              </a>
            ) : null}
          </div>
          </>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

function Rows({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="mt-3 grid gap-x-6 gap-y-2.5 text-[0.95rem] sm:grid-cols-[10rem_1fr]">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-moss max-sm:-mb-2 max-sm:text-[0.82rem]">{label}</dt>
          <dd className="[overflow-wrap:anywhere]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Money({ label, value, strong, muted }: { label: string; value: string; strong?: boolean; muted?: boolean }) {
  return (
    <>
      <dt className={muted ? "text-moss" : strong ? "font-medium" : "text-moss"}>{label}</dt>
      <dd className={`text-right tabular-nums ${strong ? "font-semibold" : ""}`}>{value}</dd>
    </>
  );
}

/** "Cancel booking": asks why, then sends the request to the office. The booking itself doesn't change. */
function CancelRequest({ booking: b, onUpdate }: { booking: AccountBookingDetail; onUpdate: (b: AccountBookingDetail) => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (b.cancelRequestedAt) {
    return (
      <p role="status" className="mt-3 rounded-xl bg-fog px-4 py-3 text-[0.92rem] leading-relaxed">
        <strong className="font-medium">We’ve received your cancel request</strong> ({formatMoment(b.cancelRequestedAt)}). Your booking stays confirmed until our team has checked it. We’ll contact you soon.
      </p>
    );
  }
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-3 inline-flex cursor-pointer items-center rounded-xl border border-alert/40 px-4 py-2.5 text-[0.92rem] font-medium text-alert transition-colors hover:border-alert hover:bg-alert/5">
        Cancel booking
      </button>
    );
  }
  return (
    <form
      className="mt-3 flex flex-col gap-3 rounded-xl border border-ink/12 p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        setMessage(null);
        try {
          onUpdate(await askToCancel(b.ref, reason));
        } catch (error) {
          setMessage(error instanceof AccountRequestError ? error.message : "Couldn’t send your request. Please try again, or call us.");
        }
        setBusy(false);
      }}
    >
      <p className="text-[0.92rem] leading-relaxed">
        <strong className="font-medium">Ask us to cancel this booking?</strong> It isn’t cancelled right away: our team checks your request and contacts you.
      </p>
      <label htmlFor="cancel-reason" className="text-[0.88rem] font-medium">
        Why do you want to cancel? <span className="font-normal text-moss">(optional)</span>
      </label>
      <textarea
        id="cancel-reason"
        rows={3}
        maxLength={CANCEL_REASON_MAX}
        value={reason}
        disabled={busy}
        onChange={(e) => setReason(e.target.value)}
        className="rounded-xl border border-ink/15 bg-white px-3.5 py-2.5 text-base outline-none focus:border-river"
      />
      {message ? (
        <p role="alert" className="rounded-xl border border-alert/30 bg-alert/5 px-4 py-3 text-[0.9rem] leading-relaxed">
          {message}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} aria-busy={busy} className="cursor-pointer rounded-xl bg-alert px-4 py-2.5 text-[0.92rem] font-medium text-white disabled:cursor-wait disabled:opacity-60">
          {busy ? "Sending…" : "Send cancel request"}
        </button>
        <button type="button" disabled={busy} onClick={() => setOpen(false)} className="cursor-pointer rounded-xl border border-ink/15 px-4 py-2.5 text-[0.92rem] font-medium hover:border-ink">
          Keep my booking
        </button>
      </div>
    </form>
  );
}

function PayNow({ booking: b, onUpdate }: { booking: AccountBookingDetail; onUpdate: (b: AccountBookingDetail) => void }) {
  const [busy, setBusy] = usePayBusy();
  const [message, setMessage] = useState<string | null>(null);
  return (
    <section className="rounded-2xl border border-ink/10 bg-white p-5 sm:p-6">
      <p className="text-[0.98rem] leading-relaxed">
        Pay <strong className="tabular-nums">{formatInr(b.payNow)}</strong> to confirm.{" "}
        {b.holdUntil ? <span className="text-moss">We’re holding it for you until {formatClock(b.holdUntil)}.</span> : null}
      </p>
      {message ? (
        <p role="alert" className="mt-3 rounded-xl border border-alert/30 bg-alert/5 px-4 py-3 text-[0.9rem] leading-relaxed">
          {message}
        </p>
      ) : null}
      <button
        type="button"
        disabled={busy}
        aria-busy={busy}
        onClick={async () => {
          setBusy(true);
          setMessage(null);
          const result = await startCheckout({}, `/api/account/bookings/${encodeURIComponent(b.ref)}/pay/`);
          if (result.kind === "redirecting") return;
          if (result.kind === "paid") return void window.location.reload();
          // The hold may have run out meanwhile: show the booking as it is now.
          const fresh = await fetchMyBooking(b.ref).catch(() => null);
          if (fresh && fresh.status !== "waiting") return onUpdate(fresh);
          setMessage(result.message);
          setBusy(false);
        }}
        className="mt-4 w-full cursor-pointer rounded-xl bg-mandarin px-6 py-3.5 font-display font-semibold text-ink transition-transform hover:-translate-y-px disabled:cursor-wait disabled:opacity-60 sm:w-auto"
      >
        {busy ? "Opening payment…" : `Pay ${formatInr(b.payNow)} now`}
      </button>
    </section>
  );
}
