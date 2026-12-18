"use client";

/**
 * The email step inside every booking form.
 * - Logged out: a plain email box (client decision, 18 Dec 2026: booking needs no email
 *   code; the code is only for logging in to see bookings), with "Did you mean …?" for
 *   common typos. The booking shows in My bookings once someone logs in with this email.
 * - Logged in: the login email, locked (decided 10 Dec 2026, option A, kept 18 Dec 2026:
 *   the confirmation and the booking always belong to the account), with "Not you? Log out".
 * The form reads the email from the `email` input, as before. `ConfirmationLine` repeats it
 * in the Pay bar, so a typo is seen before paying (18 Dec 2026).
 *
 * `useBookingAccount` also starts an empty name and phone from the customer's last booking
 * (decided 10 Dec 2026, option B: never from or into the account itself), only when logged in.
 */
import { useEffect, useId, useState, type RefObject } from "react";
import type { CustomerView } from "../account.schema";
import { getCurrentCustomer, logoutCustomer, onAccountChange } from "../account-client";
import { looksLikeEmail, suggestEmail } from "../email-suggest";

export type BookingAccount = {
  /** undefined while it's being checked; null = not logged in. */
  customer: CustomerView | null | undefined;
  /** What a logged-out customer typed. */
  typed: string;
  setTyped: (email: string) => void;
};

/** Who is logged in, kept up to date; fills an empty name and phone from the last booking. */
export function useBookingAccount(formRef: RefObject<HTMLFormElement | null>): BookingAccount {
  const [customer, setCustomer] = useState<CustomerView | null | undefined>(undefined);
  const [typed, setTyped] = useState("");

  useEffect(() => {
    let live = true;
    void getCurrentCustomer().then((c) => live && setCustomer(c));
    const off = onAccountChange(setCustomer);
    return () => {
      live = false;
      off();
    };
  }, []);

  useEffect(() => {
    const last = customer?.lastBooking;
    const form = formRef.current;
    if (!last || !form) return;
    for (const [field, value] of [["name", last.name], ["phone", last.phone]] as const) {
      const input = form.elements.namedItem(field);
      // Only an empty field: never overwrite what the customer already typed.
      if (input instanceof HTMLInputElement && !input.value.trim()) input.value = value;
    }
  }, [customer, formRef]);

  return { customer, typed, setTyped };
}

/** The email the booking will use: the login email, or what was typed. */
export const bookingEmailOf = ({ customer, typed }: BookingAccount) => (customer ? customer.email : typed.trim());

/** What the form shows when Pay is pressed without a usable email; null when it's fine. */
export function bookingEmailProblem(account: BookingAccount): string | null {
  if (account.customer) return null;
  const email = account.typed.trim();
  if (!email) return NO_EMAIL;
  return looksLikeEmail(email) ? null : BAD_EMAIL;
}

const NO_EMAIL = "Please enter your email.";
const BAD_EMAIL = "Please enter a valid email address.";

const INPUT =
  "w-full min-w-0 rounded-lg border border-ink/15 bg-cloud px-3 py-2 text-[1rem] md:text-[0.92rem] transition-colors placeholder:text-moss/50 focus:border-ink focus:outline-none aria-invalid:border-alert";

export function BookingEmail({ account, error, wide = true }: { account: BookingAccount; error?: string; wide?: boolean }) {
  const { customer, typed, setTyped } = account;
  const [busy, setBusy] = useState(false);
  const uid = useId();
  const span = wide ? "sm:col-span-2" : "";

  if (customer === undefined) {
    return <div className={`h-[3.6rem] animate-pulse rounded-lg bg-fog ${span}`} aria-busy />;
  }

  if (!customer) {
    const suggestion = suggestEmail(typed);
    // The form keeps its errors until Pay is pressed again; ours go as soon as the email is fixed.
    const shownError = error && !((error === NO_EMAIL || error === BAD_EMAIL) && looksLikeEmail(typed)) ? error : undefined;
    return (
      <div className={`flex flex-col gap-1 ${span}`}>
        <label htmlFor={`${uid}-email`} className="sr-only">
          Your email
        </label>
        <input
          id={`${uid}-email`}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={254}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder="Your email *"
          aria-invalid={!!shownError || undefined}
          aria-describedby={`${uid}-email-note`}
          className={INPUT}
        />
        <span id={`${uid}-email-note`} className={`text-[0.76rem] ${shownError ? "text-alert" : "text-moss"}`}>
          {shownError ?? "Your confirmation goes here. To see your booking later, log in with this email."}
        </span>
        {suggestion ? (
          <span className="text-[0.82rem]">
            Did you mean{" "}
            <button type="button" onClick={() => setTyped(suggestion)} className="cursor-pointer font-semibold text-river underline underline-offset-4 hover:text-ink [overflow-wrap:anywhere]">
              {suggestion}
            </button>
            ?
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <div className={`flex flex-col gap-1.5 ${span}`}>
      <span className="sr-only">Email (for your confirmation)</span>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg border border-ink/10 bg-fog/60 px-3.5 py-3">
        <span className="flex min-w-0 items-center gap-2 text-[0.98rem]">
          <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden className="shrink-0 text-river">
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
          <span className="[overflow-wrap:anywhere]">{customer.email}</span>
        </span>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await logoutCustomer();
            } catch {
              // Still logged in; the email stays.
            } finally {
              setBusy(false);
            }
          }}
          className="cursor-pointer text-[0.85rem] font-medium text-river underline underline-offset-4 hover:text-ink disabled:cursor-wait"
        >
          {busy ? "Logging out…" : "Not you? Log out"}
        </button>
      </div>
      <span className="text-[0.82rem] text-moss">Logged in. Your confirmation and the booking go to this account.</span>
      <input type="hidden" name="email" value={customer.email} />
    </div>
  );
}

/**
 * In the Pay bar: where the confirmation goes, so a typo is seen before paying (client
 * decision, 18 Dec 2026). Nothing until a whole address is typed.
 */
export function ConfirmationLine({ account }: { account: BookingAccount }) {
  const email = bookingEmailOf(account);
  if (account.customer === undefined || !looksLikeEmail(email)) return null;
  return (
    <p className="mb-1.5 text-[0.8rem] text-moss">
      Confirmation goes to <strong className="font-semibold text-ink [overflow-wrap:anywhere]">{email}</strong>
    </p>
  );
}
