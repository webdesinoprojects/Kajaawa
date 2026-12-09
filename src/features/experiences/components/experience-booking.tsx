"use client";

/**
 * Booking an experience online (BOOKING_AND_PAYMENT.md 7f, step 8). Opened by any
 * "Book now" once a priced package is picked (selection-store `bookOrEnquire`). Asks for
 * the date and contact details, sends the pick to `POST /api/bookings/` (the server prices
 * it again from the database, never from here) and opens Cashfree's checkout. Paid in full;
 * no daily limit (decided 9 Dec 2026). After paying, Cashfree returns to `/booking/<ref>/`.
 */
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { newSubmissionId, startCheckout } from "@/features/bookings/start-checkout";
import { Drawer, DRAWER_BODY } from "@/features/cab-booking/components/drawer";
import { bookableRange } from "@/ui/business-date";
import { formatInr } from "../format";
import { EXPERIENCE_BOOK_EVENT, usePackageSelection } from "./selection-store";

const INPUT = "w-full rounded-lg border border-ink/15 bg-fog px-3.5 py-3 text-[0.98rem] placeholder:text-moss/50 focus:border-ink focus:outline-none aria-invalid:border-alert";

/** Form field ← booking API field. */
const FIELD_OF: Record<string, string> = { "customer.name": "name", "customer.phone": "phone", "customer.email": "email", "customer.notes": "notes", date: "date" };

export function ExperienceBooking({ experienceSlug, experienceTitle }: { experienceSlug: string; experienceTitle: string }) {
  const [open, setOpen] = useState(false);
  const pick = usePackageSelection();
  useEffect(() => {
    const onBook = () => setOpen(true);
    window.addEventListener(EXPERIENCE_BOOK_EVENT, onBook);
    return () => window.removeEventListener(EXPERIENCE_BOOK_EVENT, onBook);
  }, []);
  return (
    <Drawer open={open && !!pick && pick.total != null} onOpenChange={setOpen} tall title="Book this experience">
      {pick && pick.total != null ? <Form key={`${pick.packageId}-${pick.total}`} experienceSlug={experienceSlug} experienceTitle={experienceTitle} pick={pick} total={pick.total} /> : null}
    </Drawer>
  );
}

function Form({ experienceSlug, experienceTitle, pick, total }: { experienceSlug: string; experienceTitle: string; pick: NonNullable<ReturnType<typeof usePackageSelection>>; total: number }) {
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submissionId = useRef(newSubmissionId());
  // From tomorrow, up to a year ahead (India time); the server checks the same.
  const range = bookableRange(1, 1);

  return (
    <form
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
        if (!/^(\+?91)?[6-9]\d{9}$/.test(get("phone").replace(/[\s-]/g, ""))) next.phone = "Please enter a valid 10-digit mobile number.";
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(get("email"))) next.email = "Please enter your email address: your booking confirmation goes there.";
        setErrors(next);
        setFailure(null);
        if (Object.keys(next).length) return;
        setBusy(true);
        const result = await startCheckout({
          kind: "experience",
          submissionId: submissionId.current,
          experience: experienceSlug,
          package: pick.packageId,
          selection: pick.selection,
          date: get("date"),
          customer: { name: get("name"), phone: get("phone"), email: get("email"), ...(get("notes") ? { notes: get("notes") } : {}) },
        });
        if (result.kind === "redirecting") return;
        if (result.kind === "paid") return void router.push(`/booking/${result.ref}/`);
        if (result.newAttempt) submissionId.current = newSubmissionId();
        const mapped: Record<string, string> = {};
        for (const [k, v] of Object.entries(result.fields)) if (FIELD_OF[k]) mapped[FIELD_OF[k]] = v;
        setErrors(mapped);
        setFailure(result.message);
        setBusy(false);
      }}
    >
      <div className={`${DRAWER_BODY} grid content-start gap-3 p-5 sm:grid-cols-2`}>
        <div className="flex flex-col gap-1 rounded-xl bg-fog p-4 sm:col-span-2">
          <span className="text-[0.82rem] text-moss">{experienceTitle}</span>
          <span className="font-display font-semibold">{pick.packageName}</span>
          <span className="text-[0.88rem] text-moss">
            {pick.travellers} · <span className="font-mono font-semibold text-ink tabular-nums">{formatInr(total)}</span>
          </span>
        </div>
        <Field label="Date" name="date" type="date" min={range.from} max={range.to} required wide error={errors.date} />
        <Field label="Your name" name="name" required autoComplete="name" error={errors.name} />
        <Field label="Phone" name="phone" type="tel" placeholder="+91" required autoComplete="tel" error={errors.phone} />
        <Field label="Email (for your confirmation)" name="email" type="email" required wide autoComplete="email" error={errors.email} />
        <p className="flex flex-col gap-1.5 sm:col-span-2">
          <label htmlFor="xb-notes" className="text-[0.85rem] font-medium">
            Anything we should know?
          </label>
          <textarea id="xb-notes" name="notes" rows={2} maxLength={1000} className={INPUT} />
        </p>
      </div>
      <div className="border-t border-ink/10 p-4" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom, 0px))" }}>
        {failure ? (
          <p role="alert" className="mb-3 rounded-xl border border-alert/30 bg-alert/5 px-4 py-3 text-[0.9rem] leading-relaxed">
            {failure}
          </p>
        ) : null}
        <p className="pb-2 text-[0.8rem] text-moss">Paid in full online. You get the confirmation by email.</p>
        <button type="submit" disabled={busy} aria-busy={busy} className="w-full cursor-pointer rounded-xl bg-mandarin px-6 py-3.5 font-display font-semibold text-ink transition-transform hover:-translate-y-px disabled:cursor-wait disabled:opacity-60">
          {busy ? "Opening payment…" : `Pay ${formatInr(total)}`}
        </button>
      </div>
    </form>
  );
}

function Field({ label, name, required, wide, error, ...rest }: { label: string; name: string; required?: boolean; wide?: boolean; error?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <p className={`flex flex-col gap-1.5 ${wide ? "sm:col-span-2" : ""}`}>
      <label htmlFor={`xb-${name}`} className="text-[0.85rem] font-medium">
        {label}
        {required ? <span className="text-alert"> *</span> : null}
      </label>
      <input id={`xb-${name}`} name={name} aria-invalid={!!error || undefined} className={INPUT} {...rest} />
      {error ? <span className="text-[0.82rem] text-alert">{error}</span> : null}
    </p>
  );
}
