import "server-only";
import { getEmailClient } from "./client";

/** What a template returns. */
export type EmailMessage = {
  subject: string;
  html: string;
  /** Plain-text copy, for inboxes that don't show HTML (and for spam filters). */
  text: string;
};

export type SendEmailOptions = EmailMessage & {
  to: string | string[];
  /** Where "Reply" goes, e.g. the customer who sent the enquiry. */
  replyTo?: string;
  /** Same key within 24 hours = Resend sends the email only once. */
  idempotencyKey?: string;
};

export type SendEmailResult =
  | { status: "sent"; id: string }
  | { status: "skipped" }
  /** `reason`: Resend's error name and message, or the network error (never the email's content). */
  | { status: "failed"; reason: string };

/** Give up waiting for Resend after this long. */
const TIMEOUT_MS = 15_000;

/**
 * Sends one email with Resend. Never throws: an email problem must never fail the
 * form that triggered it, which is already saved. Problems are logged instead.
 *  - Email not set up → "skipped" (the warning is logged once, by getEmailEnv).
 *  - Resend refuses or is unreachable → "failed", logged with the subject only.
 */
export async function sendEmail(options: SendEmailOptions): Promise<SendEmailResult> {
  const client = getEmailClient();
  if (!client) return { status: "skipped" };

  const { to, subject, html, text, replyTo, idempotencyKey } = options;
  // A header can't hold line breaks; customer text in a subject must not add any.
  const cleanSubject = subject.replace(/[\r\n]+/g, " ").slice(0, 200);

  try {
    const { data, error } = await withTimeout(
      client.resend.emails.send(
        { from: client.from, to, subject: cleanSubject, html, text, ...(replyTo ? { replyTo } : {}) },
        idempotencyKey ? { idempotencyKey } : undefined,
      ),
    );
    if (error || !data) {
      console.error(`[email] Resend refused "${cleanSubject}":`, error ?? "no data returned");
      return { status: "failed", reason: error ? `${error.name}: ${error.message}` : "Resend returned no data" };
    }
    // Id only: it finds the email in the Resend dashboard without putting customer details in the log.
    console.info(`[email] Sent ${data.id}`);
    return { status: "sent", id: data.id };
  } catch (err) {
    console.error(`[email] Could not reach Resend for "${cleanSubject}":`, err);
    return { status: "failed", reason: err instanceof Error ? err.message : String(err) };
  }
}

/** Sends a message to the admin address(es) in ADMIN_EMAIL. Never throws. */
export async function notifyAdmin(
  message: EmailMessage,
  options: { replyTo?: string; idempotencyKey?: string } = {},
): Promise<SendEmailResult> {
  const client = getEmailClient();
  if (!client) return { status: "skipped" };
  return sendEmail({ ...message, ...options, to: client.adminEmails });
}

function withTimeout<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Resend did not answer within ${TIMEOUT_MS / 1000} s`)), TIMEOUT_MS);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
