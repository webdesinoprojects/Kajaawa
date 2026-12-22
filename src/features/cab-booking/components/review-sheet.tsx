"use client";

/**
 * "Review booking": opens when a cab is chosen. One card with the trip (Edit goes
 * back to the search) and the cab "or similar" with km and free-cancellation tags,
 * traveller details, notices and inclusions with a "View Policies" sheet (tabs),
 * and a bar that stays at the bottom: Part Pay / Full Pay,
 * Pay Now. It opens as a drawer (bottom on phones, right on larger screens);
 * "View policies" turns the same drawer into the policies, with a back arrow.
 *
 * Pay (BOOKING_AND_PAYMENT.md 7d, phase 5): checks the details, sends what was chosen to
 * `POST /api/bookings/` (never a price: the server works it out), which holds the cab
 * and creates the Cashfree order; then Cashfree's checkout opens in place of the page.
 * After paying, Cashfree sends the customer to `/booking/<ref>/`. Problems (sold out,
 * the price changed, payment couldn't start) are shown here, with Call and WhatsApp.
 */
import { PayButton } from "@/ui/pay-button";
import { revealFirstError } from "@/ui/reveal-error";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { BookingEmail, bookingEmailProblem, ConfirmationLine, useBookingAccount, type BookingAccount } from "@/features/account/components/booking-email";
import { newSubmissionId, startCheckout } from "@/features/bookings/start-checkout";
import { formatInr } from "@/features/experiences/format";
import { CheckIcon, ClockIcon, CrossIcon } from "@/ui/icons";
import { CabPicture } from "./cab-picture";
import { vehicleMeta } from "./cab-rows";
import { Drawer, DRAWER_BODY } from "./drawer";
import type { CabQuote, ReviewTrip } from "../cab-booking.types";

type Errors = Partial<Record<string, string>>;

export type ReviewView = "review" | "policies";

/** A problem from the booking API, shown above the Pay bar. */
type Failure = { message: string; soldOut?: boolean };

/** Form field ← booking API field. */
const FIELD_OF: Record<string, string> = {
  "customer.name": "name",
  "customer.phone": "phone",
  "customer.email": "email",
  "customer.pickupAddress": "address",
  "customer.dropAddress": "drop",
  "customer.flight": "flight",
  "customer.notes": "notes",
};


export function ReviewSheet({ trip, quote, open, onOpenChange, onEdit }: { trip: ReviewTrip; quote: CabQuote | null; open: boolean; onOpenChange: (o: boolean) => void; onEdit: () => void }) {
  const [view, setView] = useState<ReviewView>("review");
  const close = (o: boolean) => {
    onOpenChange(o);
    if (!o) setView("review");
  };
  return (
    <Drawer
      open={open}
      onOpenChange={close}
      tall
      extraWide
      title={view === "policies" ? "Policies" : "Review booking"}
      back={view === "policies" ? () => setView("review") : () => close(false)}
    >
      {quote ? <Body key={quote.vehicle.id} trip={trip} quote={quote} view={view} setView={setView} onEdit={onEdit} /> : null}
    </Drawer>
  );
}

function Body({ trip, quote, view, setView, onEdit }: { trip: ReviewTrip; quote: CabQuote; view: ReviewView; setView: (v: ReviewView) => void; onEdit: () => void }) {
  const [mode, setMode] = useState<"part" | "full">("part");
  const [errors, setErrors] = useState<Errors>({});
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  // One id per attempt: a double click or a retry after a lost answer gets the same
  // booking back. A new one after the server said no (nothing was booked).
  const submissionId = useRef(newSubmissionId());
  const formRef = useRef<HTMLFormElement>(null);
  const account = useBookingAccount(formRef);
  const [policyTab, setPolicyTab] = useState(trip.policies[0]?.id ?? "");

  const pay = mode === "part" ? quote.part : quote.fare;
  const balance = quote.fare - quote.part;
  const kmTile = quote.hours ? `${quote.hours} hrs / ${quote.km.toLocaleString("en-IN")} km included` : quote.km ? `${quote.km.toLocaleString("en-IN")} km included` : "Point to point trip";
  const kmLine = quote.hours
    ? `Extra ₹${quote.vehicle.extraKm}/km and ₹${quote.vehicle.extraHour}/hr beyond the package`
    : quote.vehicle.extraKm && quote.km
      ? `₹${quote.vehicle.extraKm}/km will apply beyond the included kms`
      : "";

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const f = new FormData(form);
    const get = (k: string) => String(f.get(k) ?? "").trim();
    const next: Errors = {};
    if (f.has("address") && !get("address")) next.address = "Please enter the address.";
    if (!get("name")) next.name = "Please enter your name.";
    if (!/^(\+?91[\s-]?)?[6-9]\d{9}$/.test(get("phone").replace(/[\s-]/g, ""))) next.phone = "Please enter a valid 10-digit mobile number.";
    const emailProblem = bookingEmailProblem(account);
        if (emailProblem) next.email = emailProblem;
    setErrors(next);
    setFailure(null);
    if (Object.keys(next).length) {
      revealFirstError(form);
      return;
    }

    // For an airport pickup the address field is where to drop after landing; the pickup is the airport.
    const airportPickup = trip.kind === "airport-pickup";
    const optional = (k: string) => get(k) || undefined;
    const body = {
      submissionId: submissionId.current,
      trip: trip.booking,
      vehicle: quote.vehicle.id,
      payMode: mode,
      customer: {
        name: get("name"),
        phone: get("phone"),
        email: get("email"),
        pickupAddress: airportPickup ? trip.from : get("address"),
        dropAddress: airportPickup ? get("address") : optional("drop"),
        flight: optional("flight"),
        notes: optional("notes"),
      },
    };

    setBusy(true);
    const result = await startCheckout(body);
    if (result.kind === "redirecting") return;
    if (result.kind === "paid") return void router.replace(`/booking/${result.ref}/`);
    if (result.newAttempt) submissionId.current = newSubmissionId();
    const mapped: Errors = {};
    for (const [k, v] of Object.entries(result.fields)) if (FIELD_OF[k]) mapped[FIELD_OF[k]] = v;
    setErrors(mapped);
    const allInline = Object.keys(mapped).length > 0 && Object.keys(mapped).length === Object.keys(result.fields).length;
    setFailure(allInline ? null : { message: result.message, soldOut: "vehicle" in result.fields });
    setBusy(false);
    if (Object.keys(mapped).length) revealFirstError(form);
  };

  const wa = trip.whatsapp
    ? `https://wa.me/${trip.whatsapp}?text=${encodeURIComponent(`Hello, I want to book ${quote.vehicle.name} for ${trip.label}: ${trip.from} to ${trip.to}, ${trip.when}. Fare ${formatInr(quote.fare)}.`)}`
    : null;
  const tel = `tel:${trip.phone.replace(/[^0-9+]/g, "")}`;

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <>
          {/* Policies: shown in place of the review (the form stays mounted, so typed details are kept). */}
          {view === "policies" ? (
            <div className={`${DRAWER_BODY} flex flex-col`}>
              <div role="tablist" className="scrollbar-none flex gap-1.5 overflow-x-auto px-4 py-3 md:px-6">
                {trip.policies.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    role="tab"
                    aria-selected={policyTab === p.id}
                    onClick={() => setPolicyTab(p.id)}
                    className="shrink-0 cursor-pointer rounded-full border border-ink/15 px-4 py-2 text-[0.88rem] font-medium transition-colors aria-selected:border-ink aria-selected:bg-ink aria-selected:text-fog"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <ul className="flex flex-col gap-4 px-4 pb-8 md:px-6">
                {trip.policies
                  .find((p) => p.id === policyTab)
                  ?.items.map(([t, d]) => (
                    <Item key={t} title={t} text={d} ok={policyTab === "inclusions"} cross={policyTab === "exclusions"} />
                  ))}
              </ul>
            </div>
          ) : null}
          {/* Phones: one column, the traveller's details right after the summary. Desktop: summary
              and inclusions on the left, the details beside them, so little or nothing scrolls. */}
          <div className={`${DRAWER_BODY} ${view === "policies" ? "hidden" : ""}`}>
            <div className="flex flex-col gap-2.5 px-3 py-2.5 md:grid md:grid-cols-2 md:grid-rows-[auto_1fr] md:items-start md:gap-x-4 md:px-5 md:py-4">
              {/* Trip and cab */}
              <section className="flex flex-col gap-2 rounded-xl bg-fog p-3 md:gap-2.5 md:p-3.5">
                <div className="flex flex-col gap-0.5">
                  <p className="flex items-center justify-between gap-3 text-[0.8rem] font-medium text-moss">
                    {trip.label}
                    <button type="button" onClick={onEdit} className="cursor-pointer font-medium text-ink underline decoration-mandarin decoration-2 underline-offset-4">
                      Edit
                    </button>
                  </p>
                  <p className="flex items-center gap-3 font-display text-[1.05rem] font-semibold tracking-[-0.01em]">
                    {trip.from}
                    <span aria-hidden="true" className="h-px min-w-6 flex-1 border-t border-dashed border-ink/30" />
                    {trip.to}
                  </p>
                  <p className="text-[0.85rem] text-moss">{trip.when}</p>
                </div>
                <div className="flex items-center gap-3 border-t border-ink/10 pt-2">
                  <CabPicture vehicle={quote.vehicle} className="aspect-[4/3] w-16 shrink-0 overflow-hidden" />
                  <div className="flex min-w-0 flex-col">
                    <p>
                      <strong className="font-display text-[1rem] font-semibold">{quote.vehicle.name}</strong>
                      {/* Not twice when the name says it already ("Swift / Similar"). */}
                      {/similar/i.test(quote.vehicle.name) ? null : <> <span className="text-[0.8rem] text-moss">or similar</span></>}
                    </p>
                    <p className="text-[0.82rem] text-moss">{vehicleMeta(quote).join(" · ")}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Tile icon={<RoadGlyph />} text={kmTile} />
                  {trip.cancelUntil ? <Tile icon={<ClockIcon />} text={trip.cancelUntil} /> : null}
                </div>
                {quote.note ? <p className="rounded-lg bg-cloud px-3 py-2 text-[0.82rem] tabular-nums">Fare: {quote.note} = {formatInr(quote.fare)}</p> : null}
              </section>

              {/* Traveller */}
              <section className="flex flex-col gap-2 rounded-xl bg-fog p-3 md:p-3.5 md:col-start-2 md:row-span-2 md:row-start-1">
                <h3 className="font-display text-[1rem] font-semibold">Traveller details</h3>
                <div className="grid grid-cols-2 gap-2">
                  <TravellerFields trip={trip} errors={errors} account={account} />
                </div>
              </section>

              <div className="flex flex-col gap-2.5 md:col-start-1">
                {trip.notices.map((n) => (
                  <p key={n} className="rounded-xl border border-mandarin/40 bg-mandarin/10 px-3 py-2 text-[0.82rem] leading-relaxed">
                    {n}
                  </p>
                ))}
                {trip.dropNote ? <p className="rounded-xl border border-ink/10 bg-fog px-3 py-2 text-[0.82rem] leading-relaxed text-moss">{trip.dropNote}</p> : null}

                {/* Inclusions */}
                <section className="flex flex-col gap-2 rounded-xl bg-fog p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-[1rem] font-semibold">Inclusions</h3>
                    {trip.policies.length ? (
                      <button type="button" onClick={() => setView("policies")} className="cursor-pointer font-display text-[0.85rem] font-semibold underline decoration-mandarin decoration-2 underline-offset-4">
                        View policies ›
                      </button>
                    ) : null}
                  </div>
                  <ul className="flex flex-col gap-2">
                    <Item title={kmTile} text={kmLine} ok />
                    {trip.inclusions.slice(0, 3).map(([t, d]) => (
                      <Item key={t} title={t} text={d} ok />
                    ))}
                  </ul>
                </section>
              </div>
            </div>
          </div>

          {/* Pay bar */}
          <footer className={`border-t border-ink/10 bg-fog px-3 pt-2.5 md:px-5 ${view === "policies" ? "hidden" : ""}`} style={{ paddingBottom: "max(0.625rem, env(safe-area-inset-bottom, 0px))" }}>
            {failure ? (
              <div role="alert" className="mb-3 flex flex-col gap-2 rounded-xl border border-alert/30 bg-alert/5 px-4 py-2.5 text-[0.88rem] leading-relaxed">
                <p>{failure.message}</p>
                <p className="flex flex-wrap gap-x-4 gap-y-1 font-semibold">
                  {failure.soldOut ? (
                    <button type="button" onClick={onEdit} className="cursor-pointer underline decoration-mandarin decoration-2 underline-offset-4">
                      Choose another cab or date
                    </button>
                  ) : null}
                  <a href={tel} className="underline decoration-mandarin decoration-2 underline-offset-4">
                    Call {trip.phone}
                  </a>
                  {wa ? (
                    <a href={wa} target="_blank" rel="noopener" className="underline decoration-mandarin decoration-2 underline-offset-4">
                      WhatsApp us
                    </a>
                  ) : null}
                </p>
              </div>
            ) : null}
            <ConfirmationLine account={account} />
            <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-4">
              <p className="text-[0.8rem] text-moss md:flex-1">
                {mode === "part" ? `Pay ${trip.partPercent}% now, ${formatInr(balance)} to the driver.` : "Pay the full fare now, nothing to pay the driver."}
              </p>
              <div role="radiogroup" aria-label="Payment" className="grid grid-cols-2 gap-2 md:w-[22rem]">
                {(["part", "full"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={mode === m}
                    onClick={() => setMode(m)}
                    className="flex min-w-0 cursor-pointer flex-col items-start rounded-xl border border-ink/15 px-3 py-1.5 text-left md:flex-row md:items-baseline md:justify-between md:gap-2 md:py-2 transition-colors aria-checked:border-ink aria-checked:bg-ink aria-checked:text-fog"
                  >
                    <span className="text-[0.76rem] whitespace-nowrap">{m === "part" ? "Part pay" : "Full pay"}</span>
                    <span className="font-mono text-[0.95rem] font-semibold tabular-nums">{formatInr(m === "part" ? quote.part : quote.fare)}</span>
                  </button>
                ))}
              </div>
              <PayButton busy={busy} className="min-w-36 px-6 py-2.5 max-md:w-full">
                {`Pay ${formatInr(pay)}`}
              </PayButton>
            </div>
          </footer>
      </>
    </form>
  );
}

function TravellerFields({ trip, errors, account }: { trip: ReviewTrip; errors: Errors; account: BookingAccount }) {
  const address =
    trip.kind === "outstation"
      ? `Pick-up address in ${trip.from}`
      : trip.kind === "airport-pickup"
        ? `Drop address in ${trip.to}`
        : trip.kind === "airport-drop"
          ? `Pick-up address in ${trip.from}`
          : `Exact pick-up address in ${trip.from}`;
  return (
    <>
      <Field name="address" label={address} required wide error={errors.address} />
      {trip.kind === "outstation" ? <Field name="drop" label={`Drop address in ${trip.to}`} wide /> : null}
      {trip.kind.startsWith("airport") ? <Field name="flight" label="Flight number" wide maxLength={12} /> : null}
      <Field name="name" label="Full name" autoComplete="name" required error={errors.name} />
      <Field name="phone" label="Mobile number" type="tel" autoComplete="tel" required error={errors.phone} />
      <div className="col-span-2">
        <BookingEmail account={account} error={errors.email} wide={false} />
      </div>
      <Field name="notes" label="Anything we should know?" wide textarea />
    </>
  );
}

function Field({
  name,
  label,
  type = "text",
  required,
  wide,
  textarea,
  error,
  autoComplete,
  maxLength,
}: {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  wide?: boolean;
  textarea?: boolean;
  error?: string;
  autoComplete?: string;
  maxLength?: number;
}) {
  const id = `rv-${name}`;
  const inside = `${label}${required ? " *" : ""}`;
  const cls =
    "w-full min-w-0 rounded-lg border border-ink/15 bg-cloud px-3 py-2 text-[1rem] md:text-[0.92rem] transition-colors placeholder:text-moss/50 focus:border-ink focus:outline-none aria-invalid:border-mandarin";
  return (
    <p className={`flex min-w-0 flex-col gap-1 ${wide ? "col-span-2" : ""}`}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      {textarea ? (
        <textarea id={id} name={name} rows={1} placeholder={inside} className={cls} />
      ) : (
        <input id={id} name={name} type={type} placeholder={inside} autoComplete={autoComplete} maxLength={maxLength} aria-invalid={!!error || undefined} aria-describedby={error ? `${id}-err` : undefined} className={cls} />
      )}
      {error ? (
        <span id={`${id}-err`} className="text-[0.82rem] text-mandarin">
          {error}
        </span>
      ) : null}
    </p>
  );
}

function Tile({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="flex items-center gap-2 rounded-lg bg-cloud px-2.5 py-1.5 text-[0.8rem] font-medium">
      <span className="text-river">{icon}</span>
      {text}
    </div>
  );
}

function Item({ title, text, ok, cross }: { title: string; text?: string; ok?: boolean; cross?: boolean }) {
  return (
    <li className="flex gap-3">
      <span className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-[0.65rem] ${ok ? "bg-jade text-river-deep" : cross ? "bg-mandarin/20 text-mandarin" : "bg-ink/10 text-ink"}`}>
        {cross ? <CrossIcon /> : <CheckIcon />}
      </span>
      <span className="flex flex-col gap-0.5">
        <strong className="text-[0.92rem] font-semibold">{title}</strong>
        {text ? <span className="text-[0.85rem] leading-relaxed text-moss">{text}</span> : null}
      </span>
    </li>
  );
}

function RoadGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[1.1em] fill-current">
      <path d="M18 15a3 3 0 0 0-2.83 2H9.5a2.5 2.5 0 0 1 0-5h5a4.5 4.5 0 0 0 0-9H8.83A3 3 0 1 0 6 6a3 3 0 0 0 2.83-2h5.67a2.5 2.5 0 0 1 0 5h-5a4.5 4.5 0 0 0 0 9h5.67A3 3 0 1 0 18 15z" />
    </svg>
  );
}
