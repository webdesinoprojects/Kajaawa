"use client";

/**
 * Booking an experience online (BOOKING_AND_PAYMENT.md 7f, step 8). Opened by any
 * "Book now" once a priced package is picked (selection-store `bookOrEnquire`). Asks for
 * the date, the adults and children (one Travellers box that opens Adults and Kids, with the
 * ages from the tour's Settings, filled in from what was picked on the page; the price follows them) and contact details, sends them to
 * `POST /api/bookings/` (the server prices
 * it again from the database, never from here) and opens Cashfree's checkout. Paid in full;
 * a tour's date without enough places (Inventory) can still be picked, and the same form then
 * sends a query for that date instead of a payment (client request, 31 Dec 2026). After paying, Cashfree returns to `/booking/<ref>/`.
 * Laid out like the cab forms (18 Dec 2026): two columns on desktop, and the total stays in
 * the bar at the bottom with the Pay button.
 */
import { partAmount } from "@/features/cab-booking/rules";
import { DatePicker } from "@/ui/date-picker";
import { PayButton } from "@/ui/pay-button";
import { sendQuery } from "@/features/enquiry/send-query";
import { revealFirstError } from "@/ui/reveal-error";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BookingEmail, bookingEmailProblem, ConfirmationLine, useBookingAccount } from "@/features/account/components/booking-email";
import { useCheckout } from "@/features/bookings/use-checkout";
import { Drawer, DRAWER_BODY } from "@/features/cab-booking/components/drawer";
import { bookableRange } from "@/ui/business-date";
import { TravellersField } from "@/features/bookings/components/travellers-field";
import { FEW_PLACES, placesProblem, type PublicPlaces } from "@/features/tours/inventory";
import type { ExperiencePackage, KidsAge } from "@/content/experiences/schema";
import { formatInr } from "../format";
import { freeKidsLine, fromOptions, guestProblem, guestRows, guestSelection, guestsOf, quote } from "../pricing";
import { EXPERIENCE_BOOK_EVENT, usePackageSelection } from "./selection-store";

const INPUT = "w-full min-w-0 rounded-lg border border-ink/15 bg-cloud px-3 py-2 text-[1rem] md:text-[0.92rem] placeholder:text-moss/50 focus:border-ink focus:outline-none aria-invalid:border-alert";

/** Form field ← booking API field. */
const FIELD_OF: Record<string, string> = { "customer.name": "name", "customer.phone": "phone", "customer.email": "email", "customer.notes": "notes", date: "date", adults: "adults", children: "children" };

export function ExperienceBooking({
  experienceSlug,
  experienceTitle,
  packages,
  kidsAge,
  advancePercent = null,
  noun = "experience",
}: {
  experienceSlug: string;
  experienceTitle: string;
  packages: ExperiencePackage[];
  kidsAge?: KidsAge;
  /** The tour's advance (18 Dec 2026): that percent is paid online, the rest before the trip; null = paid in full. */
  advancePercent?: number | null;
  noun?: "tour" | "experience";
}) {
  const [open, setOpen] = useState(false);
  const pick = usePackageSelection();
  const pkg = pick ? packages.find((p) => p.id === pick.packageId) : undefined;
  useEffect(() => {
    const onBook = () => setOpen(true);
    window.addEventListener(EXPERIENCE_BOOK_EVENT, onBook);
    return () => window.removeEventListener(EXPERIENCE_BOOK_EVENT, onBook);
  }, []);
  return (
    <Drawer open={open && !!pick && pick.bookable} onOpenChange={setOpen} tall extraWide title={`Book this ${noun}`}>
      {pick && pkg && pick.bookable ? (
        <Form key={`${pick.packageId}-${JSON.stringify(pick.selection)}`} experienceSlug={experienceSlug} experienceTitle={experienceTitle} pick={pick} pkg={pkg} kidsAge={kidsAge} advancePercent={advancePercent} />
      ) : null}
    </Drawer>
  );
}

function Form({
  experienceSlug,
  experienceTitle,
  pick,
  pkg,
  kidsAge,
  advancePercent,
}: {
  experienceSlug: string;
  experienceTitle: string;
  pick: NonNullable<ReturnType<typeof usePackageSelection>>;
  pkg: ExperiencePackage;
  kidsAge?: KidsAge;
  advancePercent: number | null;
}) {
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const { busy, pay: checkout } = useCheckout();
  const formRef = useRef<HTMLFormElement>(null);
  const account = useBookingAccount(formRef);
  // From tomorrow, up to a year ahead (India time); the server checks the same.
  const range = bookableRange(1, 1);
  // Filled in from the page's pick; the price follows the boxes.
  const { rows, total: mostPeople } = guestRows(pkg, kidsAge);
  const [guests, setGuests] = useState(() => {
    const picked = guestsOf(pkg, pick.selection);
    return { ...picked, adults: Math.max(1, picked.adults) };
  });
  const { adults, children } = guests;
  const q = quote(pkg, guestSelection(pkg, adults, children));
  const problem = guestProblem(pkg, adults, children);
  const total = problem ? null : q.total;
  // The advance paid now, worked out as the server does (`partAmount`); null when paid in full.
  const advance = total != null && advancePercent ? partAmount(total, advancePercent) : null;
  // The package's places by date (Inventory): null while loading or when it can't be read. The server checks again.
  const [stock, setStock] = useState<PublicPlaces | null>(null);
  const [date, setDate] = useState("");
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    const stop = new AbortController();
    fetch(`/api/tours/${experienceSlug}/stock/?package=${encodeURIComponent(pkg.id)}`, { signal: stop.signal })
      .then((r) => r.json())
      .then((reply: { ok: boolean; data?: PublicPlaces | null }) => setStock(reply.ok ? (reply.data ?? null) : null))
      .catch(() => {});
    return () => stop.abort();
  }, [experienceSlug, pkg.id, asked]);
  const left = stock && date ? (stock.days[date] ?? null) : null;
  const short = stock && date ? placesProblem(left, { adults, children }) : null;
  const noDates = stock !== null && !Object.entries(stock.days).some(([iso, free]) => iso >= range.from && iso <= range.to && free.adults > 0);
  // This date (or every date) can't be booked online: the button sends a query instead.
  const query = noDates || Boolean(short);
  const [sending, setSending] = useState(false);
  // The date and people the last query was sent for: another date or group can be asked about again.
  const [sentFor, setSentFor] = useState("");
  const asking = `${date}|${adults}|${children}`;
  const sent = query && sentFor === asking;
  const openedAt = useRef(0);
  useEffect(() => {
    openedAt.current = Date.now();
  }, []);
  const few = left && !short ? [left.adults <= FEW_PLACES ? `${left.adults} for travellers` : "", children > 0 && left.children <= FEW_PLACES ? `${left.children} for kids` : ""].filter(Boolean).join(" and ") : "";
  const freeLine = freeKidsLine(kidsAge);
  const people = adults + children;
  // The package's starting price (never the child price).
  const priced = fromOptions(pkg);
  const cheapest = priced.length ? priced.reduce((a, b) => (b.price < a.price ? b : a)) : null;
  const base = cheapest
    ? {
        price: cheapest.price,
        compareAt: cheapest.compareAt && cheapest.compareAt > cheapest.price ? cheapest.compareAt : null,
        unit: pkg.pricingMode === "per-cab" ? `per cab · up to ${cheapest.guests.max} ${cheapest.guests.max === 1 ? "person" : "people"}` : pkg.pricingMode !== "group" ? "per person" : `for ${cheapest.label}`,
      }
    : null;

  return (
    <form
      ref={formRef}
      noValidate
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || sending || sent) return;
        const f = new FormData(e.currentTarget);
        const get = (k: string) => String(f.get(k) ?? "").trim();
        const next: Record<string, string> = {};
        if (!/^\d{4}-\d{2}-\d{2}$/.test(get("date")) || get("date") < range.from) next.date = "Please choose a date from tomorrow.";
        if (!get("name")) next.name = "Please enter your name.";
        if (problem) next[problem.field] = problem.message;
        if (!/^(\+?91)?[6-9]\d{9}$/.test(get("phone").replace(/[\s-]/g, ""))) next.phone = "Please enter a valid 10-digit mobile number.";
        const emailProblem = bookingEmailProblem(account);
        if (emailProblem) next.email = emailProblem;
        setErrors(next);
        setFailure(null);
        if (Object.keys(next).length) {
          revealFirstError(e.currentTarget);
          return;
        }
        if (query) {
          const notes = get("notes");
          setSending(true);
          const reply = await sendQuery(
            {
              tourSlug: experienceSlug,
              name: get("name"),
              phone: get("phone"),
              email: get("email"),
              travelDate: get("date"),
              adults,
              children,
              message: [`Query for a date without online places: ${experienceTitle}`, `Package: ${pick.packageName}`, ...(total != null ? [`Price shown: ${formatInr(total)}`] : []), ...(notes ? [`Notes: ${notes}`] : [])].join("\n"),
            },
            openedAt.current,
          );
          setSending(false);
          if (reply.ok) return setSentFor(asking);
          const { travelDate, message, ...fields } = reply.fields;
          setErrors({ ...fields, ...(travelDate ? { date: travelDate } : {}) });
          setFailure(message ?? reply.message);
          return;
        }
        const result = await checkout({
          kind: "experience",
          experience: experienceSlug,
          package: pick.packageId,
          adults,
          children,
          date: get("date"),
          customer: { name: get("name"), phone: get("phone"), email: get("email"), ...(get("notes") ? { notes: get("notes") } : {}) },
        });
        if (result.kind === "redirecting") return;
        if (result.kind === "paid") return void router.replace(`/booking/${result.ref}/`);
        const mapped: Record<string, string> = {};
        for (const [k, v] of Object.entries(result.fields)) if (FIELD_OF[k]) mapped[FIELD_OF[k]] = v;
        setErrors(mapped);
        const allInline = Object.keys(mapped).length > 0 && Object.keys(mapped).length === Object.keys(result.fields).length;
        setFailure(allInline ? null : result.message);
        // Someone may have booked the last ones meanwhile.
        if (mapped.date) setAsked((n) => n + 1);
        if (Object.keys(mapped).length) revealFirstError(formRef.current);
      }}
    >
      <div className={DRAWER_BODY}>
        <div className="flex flex-col gap-2.5 px-3 py-2.5 md:grid md:grid-cols-2 md:items-start md:gap-x-4 md:px-5 md:py-4">
          {/* The trip and its price */}
          <section className="flex flex-col gap-2 rounded-xl bg-fog p-3 md:p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col">
                <span className="text-[0.82rem] text-moss">{experienceTitle}</span>
                <span className="font-display font-semibold">{pick.packageName}</span>
              </div>
              {/* The package's own price, so the visitor sees what one costs (client request, 19 Dec 2026). */}
              {base ? (
                <div className="flex shrink-0 flex-col items-end text-right">
                  <span className="text-[0.72rem] text-moss">From</span>
                  <span className="flex items-baseline gap-1.5">
                    {base.compareAt ? <span className="font-mono text-[0.8rem] text-moss line-through tabular-nums">{formatInr(base.compareAt)}</span> : null}
                    <span className="font-mono text-[1.05rem] leading-tight font-semibold tabular-nums">{formatInr(base.price)}</span>
                  </span>
                  <span className="text-[0.72rem] text-moss">{base.unit}</span>
                </div>
              ) : null}
            </div>
            <div className="grid gap-2 border-t border-ink/10 pt-2 sm:grid-cols-2">
              <Field label="Date" name="date" type="date" min={range.from} max={range.to} required
                error={short ? undefined : errors.date}
                onPick={(iso) => {
                  setDate(iso ?? "");
                  setErrors((e) => ({ ...e, date: "" }));
                }}
              />
              <TravellersField id="xb-travellers" rows={rows} total={mostPeople} values={guests} onChange={(key, n) => setGuests((g) => ({ ...g, [key]: n }))} error={errors.adults ?? errors.children} />
              {short || noDates ? (
                <p role="status" className="rounded-lg bg-[#fdebd3] px-3 py-2 text-[0.88rem] font-medium text-[#9a4a06] sm:col-span-2">
                  {short ?? "Online booking isn't open right now. Choose your date and send us a query."}
                </p>
              ) : few ? (
                <p role="status" className="text-[0.82rem] font-medium text-[#9a4a06] sm:col-span-2">
                  Places left on this date: {few}.
                </p>
              ) : null}
              {freeLine ? <p className="text-[0.82rem] text-moss sm:col-span-2">{freeLine} No need to add them here; just tell us in the notes.</p> : null}
            </div>
            <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 rounded-lg bg-cloud px-3 py-2.5 text-[0.88rem] tabular-nums">
              {total != null ? (
                <>
                  {q.lines.map((l) => (
                    <div key={l.label} className="contents">
                      <dt className="text-moss">{pkg.pricingMode === "group" ? `${people} ${people === 1 ? "person" : "people"} · ${l.label.replace(/^Group rate · /, "")}` : `${l.qty} × ${l.label}`}</dt>
                      <dd className="text-right">{formatInr(l.amount)}</dd>
                    </div>
                  ))}
                  <dt className="font-semibold">Total</dt>
                  <dd className="text-right font-semibold">{formatInr(total)}</dd>
                  {advance != null && !query ? (
                    <>
                      <dt className="text-moss">Pay now ({advancePercent}% advance)</dt>
                      <dd className="text-right font-semibold">{formatInr(advance)}</dd>
                      <dt className="text-moss">Balance, before the trip</dt>
                      <dd className="text-right">{formatInr(total - advance)}</dd>
                    </>
                  ) : null}
                </>
              ) : (
                <dt className="col-span-2 text-moss">{problem?.message ?? "Enter at least 1 traveller to see the price."}</dt>
              )}
            </dl>
          </section>

          {/* Traveller */}
          <section className="flex flex-col gap-2 rounded-xl bg-fog p-3 md:p-3.5">
            <h3 className="font-display text-[1rem] font-semibold">Traveller details</h3>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Your name" name="name" required autoComplete="name" error={errors.name} />
              <Field label="Phone" name="phone" type="tel" required autoComplete="tel" error={errors.phone} />
              <div className="col-span-2">
                <BookingEmail account={account} error={errors.email} wide={false} />
              </div>
              <p className="col-span-2 flex flex-col">
                <label htmlFor="xb-notes" className="sr-only">
                  Anything we should know?
                </label>
                <textarea id="xb-notes" name="notes" rows={2} maxLength={1000} placeholder="Anything we should know?" className={INPUT} />
              </p>
            </div>
          </section>
        </div>
      </div>

      {/* Pay bar: the total stays in view. */}
      <div className="border-t border-ink/10 bg-fog px-3 pt-2.5 md:px-5" style={{ paddingBottom: "max(0.625rem, env(safe-area-inset-bottom, 0px))" }}>
        {failure ? (
          <p role="alert" className="mb-2 rounded-xl border border-alert/30 bg-alert/5 px-4 py-2.5 text-[0.88rem] leading-relaxed">
            {failure}
          </p>
        ) : null}
        {sent ? (
          <p role="status" className="mb-2 rounded-xl bg-river px-4 py-2.5 text-[0.9rem] text-cloud">
            Thank you. Your query for this date has been sent, and our team will contact you.
          </p>
        ) : null}
        {query ? null : <ConfirmationLine account={account} />}
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-4">
          <div className="flex flex-col gap-0.5 md:flex-1">
            {total != null ? (
              <p className="flex items-baseline justify-between gap-3 md:justify-start">
                <span className="text-[0.85rem] font-semibold">Total</span>
                <span className="font-mono text-[1.15rem] font-semibold tabular-nums">{formatInr(total)}</span>
                {advance != null && !query ? <span className="text-[0.8rem] text-moss tabular-nums">Balance {formatInr(total - advance)} later</span> : null}
              </p>
            ) : null}
            <p className="text-[0.76rem] text-moss">
              {query ? "No payment now. Our team replies about this date." : advancePercent ? "Pay the advance online; our team contacts you about the balance and the trip details." : "Paid in full online. You get the confirmation by email."}
            </p>
          </div>
          <PayButton busy={busy || sending} busyLabel={sending ? "Sending…" : undefined} disabled={sent} className="min-w-44 px-6 py-2.5 max-md:w-full">
            {query ? (sent ? "Query sent" : "Send query") : total == null ? "Pay" : advance != null ? `Pay ${formatInr(advance)} advance` : `Pay ${formatInr(total)}`}
          </PayButton>
        </div>
      </div>
    </form>
  );
}

function Field({ label, name, required, wide, error, placeholder, onPick, ...rest }: { onPick?: (iso: string | undefined) => void; label: string; name: string; required?: boolean; wide?: boolean; error?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const inside = placeholder ?? `${label}${required ? " *" : ""}`;
  return (
    <p className={`flex min-w-0 flex-col gap-1 ${wide ? "col-span-2" : ""}`}>
      <label htmlFor={`xb-${name}`} className="sr-only">
        {label}
      </label>
      {rest.type === "date" ? (
        <DatePicker id={`xb-${name}`} name={name} placeholder={inside} min={rest.min as string | undefined} max={rest.max as string | undefined} onPick={onPick} variant="box" invalid={!!error} describedBy={error ? `xb-${name}-err` : undefined} />
      ) : (
        <input id={`xb-${name}`} name={name} placeholder={inside} aria-invalid={!!error || undefined} className={INPUT} {...rest} />
      )}
      {error ? <span id={`xb-${name}-err`} className="text-[0.82rem] text-alert">{error}</span> : null}
    </p>
  );
}
