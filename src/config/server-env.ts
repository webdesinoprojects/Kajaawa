import "server-only";
import { z } from "zod";

/**
 * Server-only configuration, validated once. The only module that reads
 * private env vars.
 *
 * DATABASE_URL — PostgreSQL connection string the website uses. On Neon, the pooled
 *   one (its host contains "-pooler"). Contains a password: never log it.
 * DIRECT_URL — PostgreSQL connection without the pooler, used only by the Prisma CLI
 *   for migrations (prisma.config.ts reads it itself). Checked here so a wrong value
 *   shows up early. Contains a password: never log it.
 *   Both are optional here so the site builds without a database; src/server/db/prisma.ts
 *   reports a clear error if DATABASE_URL is missing when the database is used.
 */
const postgresUrl = z
  .string()
  .refine((v) => v.startsWith("postgresql://") || v.startsWith("postgres://"), "must start with postgresql:// or postgres://");

const schema = z.object({
  DATABASE_URL: postgresUrl.optional(),
  DIRECT_URL: postgresUrl.optional(),
});

/** True on `next start` (production build). `next dev` runs over plain http, so secure cookies are off there. */
export const isProduction = process.env.NODE_ENV === "production";

export const serverEnv = schema.parse({
  DATABASE_URL: process.env.DATABASE_URL?.trim() || undefined,
  DIRECT_URL: process.env.DIRECT_URL?.trim() || undefined,
});

/**
 * Email settings (Resend). Email is optional: if any of these is missing or wrong,
 * `getEmailEnv()` returns null, emails are skipped with a warning, and forms still save.
 * A wrong value never stops the site from starting.
 *
 * RESEND_API_KEY — Resend API key (starts with re_). Secret: never log it.
 * EMAIL_FROM — sender, e.g. "Kajaawa <enquiries@kajaawa.com>". The domain must be
 *   verified in Resend. "onboarding@resend.dev" only delivers to the Resend account's own address.
 * ADMIN_EMAIL — who gets new-enquiry emails. Several addresses: separate with commas.
 * BOOKINGS_EMAIL — optional: who gets the "New booking" email (e.g. whoever assigns the
 *   drivers). Several addresses: separate with commas. Empty → ADMIN_EMAIL.
 */
const email = z.email();

const emailSchema = z.object({
  RESEND_API_KEY: z.string().regex(/^re_\w{8,}$/, "must start with re_"),
  EMAIL_FROM: z.string().refine((v) => {
    const address = v.match(/<([^<>]+)>\s*$/)?.[1] ?? v;
    return email.safeParse(address.trim()).success;
  }, 'must be an email address or "Name <email@domain>"'),
  ADMIN_EMAIL: z
    .string()
    .transform((v) => v.split(",").map((a) => a.trim()).filter(Boolean))
    .pipe(z.array(email).min(1, "must hold at least one email address")),
  BOOKINGS_EMAIL: z
    .string()
    .transform((v) => v.split(",").map((a) => a.trim()).filter(Boolean))
    .pipe(z.array(email))
    .optional(),
});

export type EmailEnv = z.output<typeof emailSchema>;

function readEmailEnv(): EmailEnv | null {
  const raw = {
    RESEND_API_KEY: process.env.RESEND_API_KEY?.trim() || undefined,
    EMAIL_FROM: process.env.EMAIL_FROM?.trim() || undefined,
    ADMIN_EMAIL: process.env.ADMIN_EMAIL?.trim() || undefined,
    BOOKINGS_EMAIL: process.env.BOOKINGS_EMAIL?.trim() || undefined,
  };
  const missing = Object.entries(raw).filter(([k, v]) => !v && k !== "BOOKINGS_EMAIL").map(([k]) => k);
  if (missing.length) {
    console.warn(`[email] Emails are off: ${missing.join(", ")} not set. Enquiries are still saved.`);
    return null;
  }
  const parsed = emailSchema.safeParse(raw);
  if (!parsed.success) {
    // Names and reasons only: the values may be secret.
    const problems = parsed.error.issues.map((i) => `${String(i.path[0])} ${i.message}`).join("; ");
    console.warn(`[email] Emails are off: ${problems}. Enquiries are still saved.`);
    return null;
  }
  return parsed.data;
}

let emailEnvCache: { value: EmailEnv | null } | undefined;

/** Read on first use (not at import), so builds and pages without email stay quiet. Warns once. */
export function getEmailEnv(): EmailEnv | null {
  emailEnvCache ??= { value: readEmailEnv() };
  return emailEnvCache.value;
}

/**
 * Cloudinary (the photo gallery's uploads, MOVE_PLAN.md 13.1). Optional like email: if a
 * value is missing, `getCloudinaryEnv()` returns null and uploading says it is off; the
 * gallery still lists and picks photos.
 *
 * CLOUDINARY_CLOUD_NAME — the account's cloud name (in its photo addresses).
 * CLOUDINARY_API_KEY — the API key (a number).
 * CLOUDINARY_API_SECRET — signs every upload and delete. Secret: never log it or send it
 *   to the browser.
 */
const cloudinarySchema = z.object({
  CLOUDINARY_CLOUD_NAME: z.string().regex(/^[a-z0-9_-]+$/i, "must be the cloud name only"),
  CLOUDINARY_API_KEY: z.string().regex(/^\d+$/, "must be digits"),
  CLOUDINARY_API_SECRET: z.string().min(10, "looks too short"),
});

export type CloudinaryEnv = z.output<typeof cloudinarySchema>;

let cloudinaryEnvCache: { value: CloudinaryEnv | null } | undefined;

/** Read on first use; warns once (names and reasons only, never values). */
export function getCloudinaryEnv(): CloudinaryEnv | null {
  cloudinaryEnvCache ??= {
    value: (() => {
      const raw = {
        CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME?.trim() || undefined,
        CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY?.trim() || undefined,
        CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET?.trim() || undefined,
      };
      const parsed = cloudinarySchema.safeParse(raw);
      if (parsed.success) return parsed.data;
      const problems = parsed.error.issues.map((i) => `${String(i.path[0])} ${i.message}`).join("; ");
      console.warn(`[media] Photo uploads are off: ${problems}.`);
      return null;
    })(),
  };
  return cloudinaryEnvCache.value;
}

/**
 * Job queue (BullMQ on Redis, BOOKING_AND_PAYMENT.md 7c). Optional like email: if REDIS_URL
 * is missing or wrong, `getQueueEnv()` returns null, jobs are skipped with a warning, and
 * bookings still save (the database is the truth; the sweep catches up later).
 *
 * REDIS_URL — e.g. redis://127.0.0.1:6379 locally, or redis://:password@host:6379 /
 *   rediss://… (TLS) on a server. May hold a password: never log it.
 * QUEUE_PREFIX — optional, default "kajaawa". Starts every Redis key of the queues, so two
 *   copies of the site (live and staging) can share one Redis without mixing jobs.
 */
const queueSchema = z.object({
  REDIS_URL: z
    .string()
    .refine((v) => v.startsWith("redis://") || v.startsWith("rediss://"), "must start with redis:// or rediss://"),
  QUEUE_PREFIX: z
    .string()
    .regex(/^[a-z0-9][a-z0-9-]{0,39}$/, "must be lower-case letters, digits and dashes (max 40)")
    .default("kajaawa"),
});

export type QueueEnv = z.output<typeof queueSchema>;

let queueEnvCache: { value: QueueEnv | null } | undefined;

/** Read on first use; warns once (names and reasons only, never values). */
export function getQueueEnv(): QueueEnv | null {
  queueEnvCache ??= {
    value: (() => {
      const raw = {
        REDIS_URL: process.env.REDIS_URL?.trim() || undefined,
        QUEUE_PREFIX: process.env.QUEUE_PREFIX?.trim() || undefined,
      };
      if (!raw.REDIS_URL) {
        console.warn("[queue] Jobs are off: REDIS_URL not set. Bookings are still saved; emails wait until it is set.");
        return null;
      }
      const parsed = queueSchema.safeParse(raw);
      if (parsed.success) return parsed.data;
      const problems = parsed.error.issues.map((i) => `${String(i.path[0])} ${i.message}`).join("; ");
      console.warn(`[queue] Jobs are off: ${problems}.`);
      return null;
    })(),
  };
  return queueEnvCache.value;
}

/**
 * Cashfree payments (BOOKING_AND_PAYMENT.md 7d). Optional like email: if a value is missing
 * or wrong, `getCashfreeEnv()` returns null and online payment is off (bookings answer
 * "call us" instead of holding a cab that can't be paid).
 *
 * CASHFREE_APP_ID — the App ID (client id) from Cashfree → Developers → API Keys.
 * CASHFREE_SECRET_KEY — the Secret Key from the same page. Also signs the webhooks.
 *   Secret: never log it or send it to the browser.
 * CASHFREE_ENV — "sandbox" (test keys, no real money) or "production" (live keys).
 *   Test keys only work with sandbox and live keys only with production.
 * PAYMENT_BASE_URL — optional: the site's address that Cashfree sends customers back to
 *   (/booking/<ref>/) and posts webhooks to. Default https://www.kajaawa.com. Locally
 *   http://localhost:3000, or a tunnel's https address to receive webhooks (Cashfree only
 *   posts webhooks to https addresses).
 */
const cashfreeSchema = z.object({
  CASHFREE_APP_ID: z.string().min(5, "looks too short").regex(/^\S+$/, "must not contain spaces"),
  CASHFREE_SECRET_KEY: z.string().min(10, "looks too short").regex(/^\S+$/, "must not contain spaces"),
  CASHFREE_ENV: z.enum(["sandbox", "production"], "must be sandbox or production"),
  PAYMENT_BASE_URL: z
    .url({ protocol: /^https?$/, error: "must be an http(s) address" })
    .transform((v) => v.replace(/\/+$/, ""))
    .default("https://www.kajaawa.com"),
});

export type CashfreeEnv = z.output<typeof cashfreeSchema>;

let cashfreeEnvCache: { value: CashfreeEnv | null } | undefined;

/** Read on first use; warns once (names and reasons only, never values). */
export function getCashfreeEnv(): CashfreeEnv | null {
  cashfreeEnvCache ??= {
    value: (() => {
      const raw = {
        CASHFREE_APP_ID: process.env.CASHFREE_APP_ID?.trim() || undefined,
        CASHFREE_SECRET_KEY: process.env.CASHFREE_SECRET_KEY?.trim() || undefined,
        CASHFREE_ENV: process.env.CASHFREE_ENV?.trim() || undefined,
        PAYMENT_BASE_URL: process.env.PAYMENT_BASE_URL?.trim() || undefined,
      };
      const missing = Object.entries(raw).filter(([k, v]) => !v && k !== "PAYMENT_BASE_URL").map(([k]) => k);
      if (missing.length) {
        console.warn(`[payments] Online payment is off: ${missing.join(", ")} not set.`);
        return null;
      }
      const parsed = cashfreeSchema.safeParse(raw);
      if (parsed.success) return parsed.data;
      const problems = parsed.error.issues.map((i) => `${String(i.path[0])} ${i.message}`).join("; ");
      console.warn(`[payments] Online payment is off: ${problems}.`);
      return null;
    })(),
  };
  return cashfreeEnvCache.value;
}
