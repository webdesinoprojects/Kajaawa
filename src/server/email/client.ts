import "server-only";
import { Resend } from "resend";
import { getEmailEnv } from "@/config/server-env";

/**
 * The one Resend client, made on first use. `null` when email is not set up
 * (see `getEmailEnv()` in src/config/server-env.ts): callers skip sending.
 */
export type EmailClient = {
  resend: Resend;
  /** Sender, e.g. "Kajaawa <enquiries@kajaawa.com>". */
  from: string;
  /** Who gets new-enquiry emails. */
  adminEmails: string[];
  /** Who gets new-booking emails: BOOKINGS_EMAIL, else the admin addresses. */
  bookingEmails: string[];
};

let cached: { value: EmailClient | null } | undefined;

export function getEmailClient(): EmailClient | null {
  if (cached) return cached.value;
  const env = getEmailEnv();
  cached = {
    value: env ? {
          resend: new Resend(env.RESEND_API_KEY),
          from: env.EMAIL_FROM,
          adminEmails: env.ADMIN_EMAIL,
          bookingEmails: env.BOOKINGS_EMAIL?.length ? env.BOOKINGS_EMAIL : env.ADMIN_EMAIL,
        } : null,
  };
  return cached.value;
}
