"use client";

/**
 * Booking an experience online (BOOKING_AND_PAYMENT.md 7f, step 8). Opened by any
 * "Book now" once a priced package is picked (selection-store `bookOrEnquire`). Asks for
 * the date, the adults and children (the same boxes as the tour form, filled in from what
 * was picked on the page; the price follows them) and contact details, sends them to
 * `POST /api/bookings/` (the server prices
 * it again from the database, never from here) and opens Cashfree's checkout. Paid in full;
 * no daily limit (decided 9 Dec 2026). After paying, Cashfree returns to `/booking/<ref>/`.
 */
import { DatePicker } from "@/ui/date-picker";
import { PayButton } from "@/ui/pay-button";
import { revealFirstError } from "@/ui/reveal-error";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { forgetCustomer } from "@/features/account/account-client";
import { BookingEmail, useBookingAccount, VERIFY_FIRST } from "@/features/account/components/booking-email";
import { newSubmissionId, startCheckout } from "@/features/bookings/start-checkout";
import { Drawer, DRAWER_BODY } from "@/features/cab-booking/components/drawer";
import { bookableRange } from "@/ui/business-date";
import { checkGuests, guestCount, GuestFields, useGuests } from "@/features/bookings/components/guest-fields";
import type { ExperiencePackage } from "@/content/experiences/schema";
import { formatInr } from "../format";
import { guestProblem, guestSelection, guestsOf, quote } from "../pricing";
import { EXPERIENCE_BOOK_EVENT, usePackageSelection } from "./selection-store";

const INPUT = "w-full rounded-lg border border-ink/15 bg-fog px-3.5 py-3 text-[0.98rem] placeholder:text-moss/50 focus:border-ink focus:outline-none aria-invalid:border-alert";

/** Form field ← booking API field. */
const FIELD_OF: Record<string, string> = { "customer.name": "name", "customer.phone": "phone", "customer.email": "email", "customer.notes": "notes", date: "date", adults: "adults", children: "children" };

export function ExperienceBooking({ experienceSlug, experienceTitle, packages }: { experienceSlug: string; experienceTitle: string; packages: ExperiencePackage[] }) {
  const [open, setOpen] = useState(false);
  const pick = usePackageSelection();
  const pkg = pick ? packages.find((p) => p.id === pick.packageId) : undefined;
  useEffect(() => {
    const onBook = () => setOpen(true);
    window.addEventListener(EXPERIENCE_BOOK_EVENT, onBook);
    return () => window.removeEventListener(EXPERIENCE_BOOK_EVENT, onBook);
  }, []);
  return (
    <Drawer open={open && !!pick && pick.bookable} onOpenChange={setOpen} tall title="Book this experience">
      {pick && pkg && pick.bookable ? <Form key={`${pick.packageId}-${JSON.stringify(pick.selection)}`} experienceSlug={experienceSlug} experienceTitle={experienceTitle} pick={pick} pkg={pkg} /> : null}
    </Drawer>
  );
}

function Form({ experienceSlug, experienceTitle, pick, pkg }: { experienceSlug: string; experienceTitle: string; pick: NonNullable<ReturnType<typeof usePackageSelection>>; pkg: ExperiencePackage }) {
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submissionId = useRef(newSubmissionId());
  const formRef = useRef<HTMLFormElement>(null);
  const account = useBookingAccount(formRef);
  // From tomorrow, up to a year ahead (India time); the server checks the same.
  const range = bookableRange(1, 1);
  // Filled in from the page's pick; the price follows the boxes.
  const guests = useGuests(guestsOf(pkg, pick.selection));
  const adults = guestCount(guests.adults);
  const children = guestCount(guests.children);
  const q = quote(pkg, guestSelection(pkg, adults, children));
  const problem = adults > 0 ? guestProblem(pkg, adults, children) : null;
  const total = problem ? null : q.total;
  const people = adults + children;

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
        if (!/^\d{4}-\d{2}-\d{2}$/.test(get("date")) || get("date") < range.from) next.date = "Please choose a date from tomorrow.";
        if (!get("name")) next.name = "Please enter your name.";
        Object.assign(next, checkGuests(guests));
        if (!next.adults && !next.children && problem) next[problem.field] = problem.message;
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
          kind: "experience",
          submissionId: submissionId.current,
          experience: experienceSlug,
          package: pick.packageId,
          adults,
          children,
          date: get("date"),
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
          <span className="text-[0.82rem] text-moss">{experienceTitle}</span>
          <span className="font-display font-semibold">{pick.packageName}</span>
        </div>
        <Field label="Date" name="date" type="date" min={range.from} max={range.to} required wide error={errors.date} />
        <GuestFields idPrefix="xb" guests={guests} errors={errors} />
        <Field label="Your name" name="name" required autoComplete="name" error={errors.name} />
        <Field label="Phone" name="phone" type="tel" required autoComplete="tel" error={errors.phone} />
        <BookingEmail account={account} error={errors.email} />
        <p className="flex flex-col gap-1.5 sm:col-span-2">
          <label htmlFor="xb-notes" className="sr-only">
            Anything we should know?
          </label>
          <textarea id="xb-notes" name="notes" rows={2} maxLength={1000} placeholder="Anything we should know?" className={INPUT} />
        </p>
        <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 rounded-xl border border-ink/10 p-4 text-[0.92rem] tabular-nums sm:col-span-2">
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
            </>
          ) : (
            <dt className="col-span-2 text-moss">{problem?.message ?? "Enter at least 1 adult to see the price."}</dt>
          )}
        </dl>
      </div>
      <div className="border-t border-ink/10 p-4" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom, 0px))" }}>
        {failure ? (
          <p role="alert" className="mb-3 rounded-xl border border-alert/30 bg-alert/5 px-4 py-3 text-[0.9rem] leading-relaxed">
            {failure}
          </p>
        ) : null}
        <p className="pb-2 text-[0.8rem] text-moss">Paid in full online. You get the confirmation by email.</p>
        <PayButton busy={busy} className="w-full">
          {total != null ? `Pay ${formatInr(total)}` : "Pay"}
        </PayButton>
      </div>
    </form>
  );
}

function Field({ label, name, required, wide, error, placeholder, ...rest }: { label: string; name: string; required?: boolean; wide?: boolean; error?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const inside = placeholder ?? `${label}${required ? " *" : ""}`;
  return (
    <p className={`flex flex-col gap-1.5 ${wide ? "sm:col-span-2" : ""}`}>
      <label htmlFor={`xb-${name}`} className="sr-only">
        {label}
      </label>
      {rest.type === "date" ? (
        <DatePicker id={`xb-${name}`} name={name} placeholder={inside} min={rest.min as string | undefined} max={rest.max as string | undefined} variant="box" invalid={!!error} describedBy={error ? `xb-${name}-err` : undefined} />
      ) : (
        <input id={`xb-${name}`} name={name} placeholder={inside} aria-invalid={!!error || undefined} className={INPUT} {...rest} />
      )}
      {error ? <span id={`xb-${name}-err`} className="text-[0.82rem] text-alert">{error}</span> : null}
    </p>
  );
}
