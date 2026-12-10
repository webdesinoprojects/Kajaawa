"use client";

/**
 * Booking a tour online (BOOKING_AND_PAYMENT.md 7f, step 9b). Opened by the price box's
 * "Book online" for the price tier that is picked. Asks for the start date, the travellers
 * and contact details, sends the pick to `POST /api/bookings/` (the server prices it again
 * from the database, never from here) and opens Cashfree's checkout. An advance is paid
 * online; the office collects the rest before the trip. No daily limit (decided 9 Dec 2026).
 * After paying, Cashfree returns to `/booking/<ref>/`.
 */
import { DatePicker } from "@/ui/date-picker";
import { PayButton } from "@/ui/pay-button";
import { revealFirstError } from "@/ui/reveal-error";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { forgetCustomer } from "@/features/account/account-client";
import { BookingEmail, useBookingAccount, VERIFY_FIRST } from "@/features/account/components/booking-email";
import { TOUR_PART_PERCENT } from "@/features/bookings/bookings.schema";
import { newSubmissionId, startCheckout } from "@/features/bookings/start-checkout";
import { partAmount } from "@/features/cab-booking/rules";
import { Drawer, DRAWER_BODY } from "@/features/cab-booking/components/drawer";
import { formatInr } from "@/features/experiences/format";
import { bookableRange } from "@/ui/business-date";

const INPUT = "w-full rounded-lg border border-ink/15 bg-fog px-3.5 py-3 text-[0.98rem] placeholder:text-moss/50 focus:border-ink focus:outline-none aria-invalid:border-alert";

/** Form field ← booking API field. */
const FIELD_OF: Record<string, string> = {
  "customer.name": "name",
  "customer.phone": "phone",
  "customer.email": "email",
  "customer.notes": "notes",
  date: "date",
  adults: "adults",
  children: "children",
  tier: "date",
};

export type TourPick = {
  slug: string;
  title: string;
  /** The price's place in the tour's price list, and its name ("" when it has none). */
  tier: number;
  tierName: string;
  /** Rupees per person. */
  amount: number;
  adultsMax: number | null;
  childrenMax: number | null;
};

export function TourBooking({ pick, open, onOpenChange }: { pick: TourPick; open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange} tall title="Book this tour">
      <Form key={`${pick.tier}-${pick.amount}`} pick={pick} />
    </Drawer>
  );
}

function Form({ pick }: { pick: TourPick }) {
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const submissionId = useRef(newSubmissionId());
  const formRef = useRef<HTMLFormElement>(null);
  const account = useBookingAccount(formRef);
  // From tomorrow, up to a year ahead (India time); the server checks the same.
  const range = bookableRange(1, 1);

  const people = Math.max(adults, 0) + Math.max(children, 0);
  const total = pick.amount * people;
  const advance = people > 0 ? partAmount(total, TOUR_PART_PERCENT) : 0;

  return (
    <form
      ref={formRef}
      noValidate
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const f = new FormData(e.currentTarget);
        const get = (k: string) => String(f.get(k) ?? "").trim();
        const next: Record<string, string> = {};
        if (!/^\d{4}-\d{2}-\d{2}$/.test(get("date")) || get("date") < range.from) next.date = "Please choose a start date from tomorrow.";
        if (!Number.isInteger(adults) || adults < 1) next.adults = "At least 1 adult.";
        else if (pick.adultsMax != null && adults > pick.adultsMax) next.adults = `Up to ${pick.adultsMax} adults online. For a bigger group, please call us.`;
        if (!Number.isInteger(children) || children < 0) next.children = "Enter 0 or more.";
        else if (pick.childrenMax != null && children > pick.childrenMax) next.children = `Up to ${pick.childrenMax} children online. For a bigger group, please call us.`;
        if (!get("name")) next.name = "Please enter your name.";
        if (!/^(\+?91)?[6-9]\d{9}$/.test(get("phone").replace(/[\s-]/g, ""))) next.phone = "Please enter a valid 10-digit mobile number.";
        if (!account.customer) next.email = VERIFY_FIRST;
        setErrors(next);
        setFailure(null);
        if (Object.keys(next).length) {
          setFailure("Please fill in the highlighted details, then press Pay again.");
          revealFirstError(e.currentTarget);
          return;
        }
        setBusy(true);
        const result = await startCheckout({
          kind: "tour",
          submissionId: submissionId.current,
          tour: pick.slug,
          tier: pick.tier,
          tierName: pick.tierName,
          date: get("date"),
          adults,
          children,
          customer: { name: get("name"), phone: get("phone"), email: get("email"), ...(get("notes") ? { notes: get("notes") } : {}) },
        });
        if (result.kind === "redirecting") return;
        if (result.kind === "paid") return void router.replace(`/booking/${result.ref}/`);
        if (result.newAttempt) submissionId.current = newSubmissionId();
        if (result.needsLogin) forgetCustomer();
        const mapped: Record<string, string> = {};
        for (const [k, v] of Object.entries(result.fields)) if (FIELD_OF[k]) mapped[FIELD_OF[k]] = v;
        setErrors(mapped);
        setFailure(result.message);
        setBusy(false);
        if (Object.keys(mapped).length) revealFirstError(formRef.current);
      }}
    >
      <div className={`${DRAWER_BODY} grid content-start gap-3 p-5 sm:grid-cols-2`}>
        <div className="flex flex-col gap-1 rounded-xl bg-fog p-4 sm:col-span-2">
          <span className="font-display font-semibold">{pick.title}</span>
          {pick.tierName ? <span className="text-[0.88rem] text-moss">{pick.tierName}</span> : null}
          <span className="text-[0.88rem] text-moss">
            <span className="font-mono font-semibold text-ink tabular-nums">{formatInr(pick.amount)}</span> per person
          </span>
        </div>
        <Field label="Start date" name="date" type="date" min={range.from} max={range.to} required wide error={errors.date} />
        <Field label="Adults" name="adults" type="number" inputMode="numeric" min={1} max={pick.adultsMax ?? undefined} value={Number.isNaN(adults) ? "" : adults} onChange={(e) => setAdults(e.currentTarget.valueAsNumber)} required error={errors.adults} />
        <Field label="Children" name="children" type="number" inputMode="numeric" min={0} max={pick.childrenMax ?? undefined} value={Number.isNaN(children) ? "" : children} onChange={(e) => setChildren(e.currentTarget.valueAsNumber)} error={errors.children} />
        <Field label="Your name" name="name" required autoComplete="name" error={errors.name} />
        <Field label="Phone" name="phone" type="tel" placeholder="+91" required autoComplete="tel" error={errors.phone} />
        <BookingEmail account={account} error={errors.email} />
        <p className="flex flex-col gap-1.5 sm:col-span-2">
          <label htmlFor="tb-notes" className="text-[0.85rem] font-medium">
            Anything we should know?
          </label>
          <textarea id="tb-notes" name="notes" rows={2} maxLength={1000} className={INPUT} />
        </p>
        <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 rounded-xl border border-ink/10 p-4 text-[0.92rem] tabular-nums sm:col-span-2">
          <dt className="text-moss">
            {people} {people === 1 ? "person" : "people"} × {formatInr(pick.amount)}
          </dt>
          <dd className="text-right font-semibold">{formatInr(total)}</dd>
          <dt className="text-moss">Pay now ({TOUR_PART_PERCENT}% advance)</dt>
          <dd className="text-right font-semibold">{formatInr(advance)}</dd>
          <dt className="text-moss">Balance, before the trip</dt>
          <dd className="text-right">{formatInr(total - advance)}</dd>
        </dl>
      </div>
      <div className="border-t border-ink/10 p-4" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom, 0px))" }}>
        {failure ? (
          <p role="alert" className="mb-3 rounded-xl border border-alert/30 bg-alert/5 px-4 py-3 text-[0.9rem] leading-relaxed">
            {failure}
          </p>
        ) : null}
        <p className="pb-2 text-[0.8rem] text-moss">Children are charged like adults. Our team contacts you about the balance and the trip details.</p>
        <PayButton busy={busy} disabled={advance < 1} className="w-full">
          {`Pay ${formatInr(advance)} advance`}
        </PayButton>
      </div>
    </form>
  );
}

function Field({ label, name, required, wide, error, ...rest }: { label: string; name: string; required?: boolean; wide?: boolean; error?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <p className={`flex flex-col gap-1.5 ${wide ? "sm:col-span-2" : ""}`}>
      <label htmlFor={`tb-${name}`} className="text-[0.85rem] font-medium">
        {label}
        {required ? <span className="text-alert"> *</span> : null}
      </label>
      {rest.type === "date" ? (
        <DatePicker id={`tb-${name}`} name={name} placeholder="Choose a date" min={rest.min as string | undefined} max={rest.max as string | undefined} variant="box" invalid={!!error} describedBy={error ? `tb-${name}-err` : undefined} />
      ) : (
        <input id={`tb-${name}`} name={name} aria-invalid={!!error || undefined} className={INPUT} {...rest} />
      )}
      {error ? <span id={`tb-${name}-err`} className="text-[0.82rem] text-alert">{error}</span> : null}
    </p>
  );
}
