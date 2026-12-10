"use client";

/**
 * "Review booking": opens when a cab is chosen. Trip summary (Edit goes back to
 * the search), the cab "or similar" with km and free-cancellation tiles, the
 * fare breakdown, notices, inclusions with a "View Policies" sheet (tabs),
 * traveller details, and a bar that stays at the bottom: Part Pay / Full Pay,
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
import { forgetCustomer } from "@/features/account/account-client";
import { BookingEmail, useBookingAccount, VERIFY_FIRST, type BookingAccount } from "@/features/account/components/booking-email";
import { newSubmissionId, startCheckout } from "@/features/bookings/start-checkout";
import { formatInr } from "@/features/experiences/format";
import { CheckIcon, ClockIcon, CrossIcon } from "@/ui/icons";
import { CarArt } from "./car-art";
import { vehicleMeta } from "./cab-rows";
import { Drawer, DRAWER_BODY } from "./drawer";
import type { CabQuote, ReviewTrip } from "../cab-booking.types";

type Errors = Partial<Record<string, string>>;

export type ReviewView = "review" | "policies";

/** A problem from the booking API, shown above the Pay bar. */
type Failure = { message: string; soldOut?: boolean; /** Only a missing field: no "call us" links. */ fieldsOnly?: boolean };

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
    if (!account.customer) next.email = VERIFY_FIRST;
    setErrors(next);
    setFailure(null);
    if (Object.keys(next).length) {
      setFailure({ message: "Please fill in the highlighted traveller details, then press Pay again.", fieldsOnly: true });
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
    if (result.needsLogin) forgetCustomer();
    const mapped: Errors = {};
    for (const [k, v] of Object.entries(result.fields)) if (FIELD_OF[k]) mapped[FIELD_OF[k]] = v;
    setErrors(mapped);
    setFailure({ message: result.message, soldOut: "vehicle" in result.fields });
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
          <div className={`${DRAWER_BODY} flex-col gap-3 px-3 py-4 md:px-6 md:py-6 ${view === "policies" ? "hidden" : "flex"}`}>
            {/* Trip */}
            <section className="flex flex-col gap-2 rounded-xl bg-fog p-5">
              <p className="text-[0.82rem] font-medium text-moss">{trip.label}</p>
              <p className="flex items-center gap-3 font-display text-[1.15rem] font-semibold tracking-[-0.01em]">
                {trip.from}
                <span aria-hidden="true" className="h-px min-w-8 flex-1 border-t border-dashed border-ink/30" />
                {trip.to}
              </p>
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.9rem] text-moss">
                {trip.when}
                <button type="button" onClick={onEdit} className="cursor-pointer font-medium text-ink underline decoration-mandarin decoration-2 underline-offset-4">
                  Edit
                </button>
              </p>
            </section>

            {/* Cab */}
            <section className="flex flex-col gap-4 rounded-xl bg-fog p-5">
              <div className="flex items-center gap-4">
                <span className="grid aspect-[4/3] w-24 shrink-0 place-items-center rounded-lg bg-cloud px-2">
                  <CarArt shape={quote.vehicle.shape} className="w-full" />
                </span>
                <div className="flex flex-col gap-1">
                  <p>
                    <strong className="font-display text-[1.1rem] font-semibold">{quote.vehicle.name}</strong> <span className="text-[0.85rem] text-moss">or similar</span>
                  </p>
                  <p className="text-[0.88rem] text-moss">{vehicleMeta(quote).join(" · ")}</p>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <Tile icon={<RoadGlyph />} text={kmTile} />
                {trip.cancelUntil ? <Tile icon={<ClockIcon />} text={trip.cancelUntil} /> : null}
              </div>
              {quote.note ? <p className="rounded-lg bg-cloud px-4 py-3 text-[0.88rem] tabular-nums">Fare: {quote.note} = {formatInr(quote.fare)}</p> : null}
            </section>

            {trip.notices.map((n) => (
              <p key={n} className="rounded-xl border border-mandarin/40 bg-mandarin/10 px-4 py-3 text-[0.9rem] leading-relaxed">
                {n}
              </p>
            ))}
            {trip.dropNote ? <p className="rounded-xl border border-ink/10 bg-fog px-4 py-3 text-[0.88rem] leading-relaxed text-moss">{trip.dropNote}</p> : null}

            {/* Inclusions */}
            <section className="flex flex-col gap-3 rounded-xl bg-fog p-5">
              <h3 className="font-display text-[1.05rem] font-semibold">Inclusions</h3>
              <ul className="flex flex-col gap-3">
                <Item title={kmTile} text={kmLine} ok />
                {trip.inclusions.slice(0, 3).map(([t, d]) => (
                  <Item key={t} title={t} text={d} ok />
                ))}
              </ul>
              {trip.policies.length ? (
                <button type="button" onClick={() => setView("policies")} className="cursor-pointer self-start font-display text-[0.92rem] font-semibold underline decoration-mandarin decoration-2 underline-offset-4">
                  View policies ›
                </button>
              ) : null}
            </section>

            {/* Traveller */}
            <section className="flex flex-col gap-4 rounded-xl bg-fog p-5">
              <h3 className="font-display text-[1.05rem] font-semibold">Traveller details</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <TravellerFields trip={trip} errors={errors} account={account} />
              </div>
            </section>
          </div>

          {/* Pay bar */}
          <footer className={`border-t border-ink/10 bg-fog px-3 pt-3 md:px-6 ${view === "policies" ? "hidden" : ""}`} style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom, 0px))" }}>
            {failure ? (
              <div role="alert" className="mb-3 flex flex-col gap-2 rounded-xl border border-alert/30 bg-alert/5 px-4 py-2.5 text-[0.88rem] leading-relaxed">
                <p>{failure.message}</p>
                <p className={`flex flex-wrap gap-x-4 gap-y-1 font-semibold ${failure.fieldsOnly ? "hidden" : ""}`}>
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
            <p className="pb-2 text-[0.8rem] text-moss">
              {mode === "part" ? `Pay ${trip.partPercent}% now, ${formatInr(balance)} to the driver.` : "Pay the full fare now, nothing to pay the driver."}
            </p>
            <div className="flex flex-wrap items-stretch gap-2">
              <div role="radiogroup" aria-label="Payment" className="grid flex-1 grid-cols-2 gap-2">
                {(["part", "full"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={mode === m}
                    onClick={() => setMode(m)}
                    className="flex cursor-pointer flex-col items-start rounded-xl border border-ink/15 px-3 py-2 text-left transition-colors aria-checked:border-ink aria-checked:bg-ink aria-checked:text-fog"
                  >
                    <span className="text-[0.78rem]">{m === "part" ? "Part pay" : "Full pay"}</span>
                    <span className="font-mono font-semibold tabular-nums">{formatInr(m === "part" ? quote.part : quote.fare)}</span>
                  </button>
                ))}
              </div>
              <PayButton busy={busy} className="min-w-36 px-6 py-0 max-sm:w-full max-sm:py-3.5">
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
      ? { label: `Pick-up address in ${trip.from}`, placeholder: "House, street, landmark" }
      : trip.kind === "airport-pickup"
        ? { label: `Drop address in ${trip.to}`, placeholder: "Hotel, street, landmark" }
        : trip.kind === "airport-drop"
          ? { label: `Pick-up address in ${trip.from}`, placeholder: "Hotel, street, landmark" }
          : { label: `Exact pick-up address in ${trip.from}`, placeholder: "House, street, landmark" };
  return (
    <>
      <Field name="address" label={address.label} placeholder={address.placeholder} required wide error={errors.address} />
      {trip.kind === "outstation" ? <Field name="drop" label={`Drop address in ${trip.to}`} placeholder="Hotel, street, landmark" wide /> : null}
      {trip.kind.startsWith("airport") ? <Field name="flight" label="Flight number" placeholder="6E 2341" maxLength={12} /> : null}
      <Field name="name" label="Full name" autoComplete="name" required error={errors.name} />
      <Field name="phone" label="Mobile number" type="tel" placeholder="+91" autoComplete="tel" required error={errors.phone} />
      <BookingEmail account={account} error={errors.email} />
      <Field name="notes" label="Anything we should know?" wide textarea />
    </>
  );
}

function Field({
  name,
  label,
  type = "text",
  placeholder,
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
  placeholder?: string;
  required?: boolean;
  wide?: boolean;
  textarea?: boolean;
  error?: string;
  autoComplete?: string;
  maxLength?: number;
}) {
  const id = `rv-${name}`;
  const cls =
    "w-full rounded-lg border border-ink/15 bg-cloud px-3.5 py-3 text-[0.98rem] transition-colors placeholder:text-moss/50 focus:border-ink focus:outline-none aria-invalid:border-mandarin";
  return (
    <p className={`flex flex-col gap-1.5 ${wide ? "sm:col-span-2" : ""}`}>
      <label htmlFor={id} className="text-[0.85rem] font-medium">
        {label}
        {required ? <span className="text-mandarin"> *</span> : null}
      </label>
      {textarea ? (
        <textarea id={id} name={name} rows={2} className={cls} />
      ) : (
        <input id={id} name={name} type={type} placeholder={placeholder} autoComplete={autoComplete} maxLength={maxLength} aria-invalid={!!error || undefined} aria-describedby={error ? `${id}-err` : undefined} className={cls} />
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
    <div className="flex items-center gap-3 rounded-lg bg-cloud px-4 py-3 text-[0.88rem] font-medium">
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
