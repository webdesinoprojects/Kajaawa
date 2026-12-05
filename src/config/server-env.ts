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
});

export type EmailEnv = z.output<typeof emailSchema>;

function readEmailEnv(): EmailEnv | null {
  const raw = {
    RESEND_API_KEY: process.env.RESEND_API_KEY?.trim() || undefined,
    EMAIL_FROM: process.env.EMAIL_FROM?.trim() || undefined,
    ADMIN_EMAIL: process.env.ADMIN_EMAIL?.trim() || undefined,
  };
  const missing = Object.entries(raw).filter(([, v]) => !v).map(([k]) => k);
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
