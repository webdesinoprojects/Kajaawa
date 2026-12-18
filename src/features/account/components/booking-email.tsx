"use client";

/**
 * The email step inside every booking form (CUSTOMER_ACCOUNTS.md, Phase 4). Replaces the
 * old "Email (for your confirmation)" field.
 * - Logged out: the email field with "Verify email" → a code by email → logged in. The Pay
 *   button only works after that; the server refuses a booking without a login anyway.
 * - Logged in: the login email, locked (decided 10 Dec 2026, option A: the confirmation
 *   and the booking always belong to the account), with "Not you? Log out".
 * The form reads the email from the hidden `email` input, as before.
 *
 * `useBookingAccount` also starts an empty name and phone from the customer's last booking
 * (decided 10 Dec 2026, option B: never from or into the account itself).
 */
import { useEffect, useState, type RefObject } from "react";
import type { CustomerView } from "../account.schema";
import { getCurrentCustomer, logoutCustomer, onAccountChange } from "../account-client";
import { CodeLogin } from "./code-login";

export type BookingAccount = {
  /** undefined while it's being checked; null = not logged in. */
  customer: CustomerView | null | undefined;
};

/** Who is logged in, kept up to date; fills an empty name and phone from the last booking. */
export function useBookingAccount(formRef: RefObject<HTMLFormElement | null>): BookingAccount {
  const [customer, setCustomer] = useState<CustomerView | null | undefined>(undefined);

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

  return { customer };
}

/** What the form shows when Pay is pressed before the email is verified. */
export const VERIFY_FIRST = "Verify your email first: press “Verify email” and type the code we send.";

export function BookingEmail({ account, error, wide = true, compact = false }: { account: BookingAccount; error?: string; wide?: boolean; compact?: boolean }) {
  const { customer } = account;
  const [busy, setBusy] = useState(false);
  const span = wide ? "sm:col-span-2" : "";

  if (customer === undefined) {
    return <div className={`h-[4.6rem] animate-pulse rounded-lg bg-fog ${span}`} aria-busy />;
  }

  if (!customer) {
    return (
      <div className={`${compact ? "" : "rounded-xl border border-ink/10 p-4"} ${span}`}>
        <CodeLogin
          onDone={() => {
            /* The account change reaches every form and the header through onAccountChange. */
          }}
          emailLabel={compact ? "Your email *" : "Email (for your confirmation)"}
          emailHint="We’ll email you a code to check it’s yours. Your booking then shows in My bookings."
          sendLabel="Verify email"
          verifyLabel="Verify"
          outsideError={error}
          hideEmailLabel
          compact={compact}
        />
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
      <span className="text-[0.82rem] text-moss">Verified. Your confirmation and the booking go to this account.</span>
      <input type="hidden" name="email" value={customer.email} />
    </div>
  );
}
