/**
 * Customer login forms (email → code), shared by the browser (instant feedback) and
 * the server (the real gate). Uses `zod/mini` because it ships to the browser.
 */
import * as z from "zod/mini";
import { LOGIN_CODE } from "@/config/account";

const email = z.pipe(
  z.string().check(z.trim(), z.toLowerCase(), z.maxLength(254, "Enter a valid email address.")),
  z.email("Enter a valid email address."),
);

/** Spaces typed or pasted into the code ("482 913") are ignored. */
const code = z.pipe(
  z.string().check(z.maxLength(20, "Enter the 6-digit code.")),
  z.transform((v: string) => v.replace(/\s+/g, "")),
).check(z.refine((v: string) => new RegExp(`^\\d{${LOGIN_CODE.length}}$`).test(v), `Enter the ${LOGIN_CODE.length}-digit code.`));

export const sendCodeSchema = z.object({ email });
export const verifyCodeSchema = z.object({ email, code });

/**
 * "My details" (Phase 6): the customer's own name and phone. Both may be left empty. The
 * email is the login and doesn't change here. The phone is saved as 10 digits, like bookings.
 */
export const detailsSchema = z.object({
  name: z.pipe(
    z.string().check(z.trim(), z.maxLength(100, "At most 100 characters.")),
    z.transform((v: string) => (v ? v : null)),
  ),
  phone: z
    .pipe(
      z.string().check(z.maxLength(20, "Enter a 10-digit mobile number.")),
      z.transform((v: string) => v.replace(/[\s-]/g, "").replace(/^(\+?91)(?=\d{10}$)/, "")),
    )
    .check(z.refine((v: string) => v === "" || /^[6-9]\d{9}$/.test(v), "Enter a valid 10-digit mobile number.")),
});
export type DetailsInput = z.input<typeof detailsSchema>;
export type DetailsField = keyof DetailsInput;

export type SendCodeInput = z.input<typeof sendCodeSchema>;
export type VerifyCodeInput = z.input<typeof verifyCodeSchema>;
export type VerifyCodeField = keyof VerifyCodeInput;

/** Maps validation issues to one message per field (the first one wins). */
export function accountFieldErrors<F extends string>(error: z.core.$ZodError): Partial<Record<F, string>> {
  const out: Partial<Record<F, string>> = {};
  for (const issue of error.issues) {
    const key = issue.path[0] as F | undefined;
    if (key && !(key in out)) out[key] = issue.message;
  }
  return out;
}

/** The logged-in customer, as `GET /api/account/me/` returns it. */
export type CustomerView = {
  email: string;
  name: string | null;
  phone: string | null;
  /**
   * Name and phone typed in their last booking, to start the next booking form with
   * (decided 10 Dec 2026: never saved to the account itself, since a booking may be for
   * someone else). Null before their first booking.
   */
  lastBooking?: { name: string; phone: string } | null;
};
