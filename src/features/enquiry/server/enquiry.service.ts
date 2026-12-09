import "server-only";
import { after } from "next/server";
import { getContact } from "@/features/settings/server/settings.service";
import { tourTitle } from "@/features/tours/server/tours.service";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { hasPermission } from "@/server/auth/permissions";
import { diffFields, recordAudit } from "@/features/audit/server/audit.service";
import { isUuid } from "@/server/db/ids";
import { containsAny, pagedList } from "@/server/db/paged-list";
import { getDb } from "@/server/db/prisma";
import { isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import { notifyAdmin } from "@/server/email/send-email";
import { enquiryEmail } from "@/server/email/templates/enquiry";
import { ApiError } from "@/server/utils/api-error";
import type { ListQuery, Paged } from "@/server/utils/list-query";
import { formSubmissionLimit, MIN_FILL_MS } from "@/server/utils/rate-limit";
import { isDatabaseDown } from "@/server/utils/with-error-handler";
import { ENQUIRY_STATUS_LIST, enquiryAdminErrors, updateEnquiryAdminSchema, type EnquiryStatus } from "../enquiry-admin.schema";
import { enquirySchema, fieldErrors } from "../enquiry.schema";
import type { AdminEnquiry } from "../enquiry.types";

const SENT_MESSAGE = "Thank you for your message. It has been sent.";
const phoneFallback = async () => `Please WhatsApp or call us on ${(await getContact()).call.value}.`;

export type CreateEnquiryResult = {
  /**
   * Id (UUID) of the enquiry. `null` when a bot was caught, or when a repeated
   * form's id could not be looked up. Keep it on the server: a `null` here would
   * tell a bot that it was caught.
   */
  id: string | null;
  message: string;
};

/**
 * Business logic for the general and tour query forms. Enquiries live in
 * PostgreSQL (`enquiries`, via Prisma).
 *
 * Steps: validate → stop bots → rate limit → look up the tour → save → email the admin (after the reply).
 * Fails by throwing ApiError; the route's withErrorHandler turns that into the
 * standard error response.
 *
 * @param raw       the parsed JSON body, not trusted yet
 * @param clientKey who is sending (the client IP), used for rate limiting
 */
export async function createEnquiry(raw: unknown, clientKey: string): Promise<CreateEnquiryResult> {
  // 1. Validate with the same zod schema the form uses in the browser.
  //    The browser check can be skipped (Postman, bots), so this is the real gate.
  const parsed = enquirySchema.safeParse(raw);
  if (!parsed.success) throw ApiError.validation(fieldErrors(parsed.error));
  const input = parsed.data;

  // 2. Honeypot (a hidden field people never see) or time trap (sent faster than a
  //    person can type): a bot sent this. Answer exactly like a success so the bot
  //    learns nothing, but save nothing.
  if (input.website || input.elapsedMs < MIN_FILL_MS) return { id: null, message: SENT_MESSAGE };

  // 3. Rate limit. The reply also says how long to wait (Retry-After).
  const limit = formSubmissionLimit.take(clientKey);
  if (!limit.allowed) {
    throw ApiError.rateLimited(limit.retryAfterSec, `Too many enquiries in a short time. ${await phoneFallback()}`);
  }

  // 4. The browser only says which tour (a slug). The title comes from the published
  //    tour in the database, so nobody can submit a made-up tour name. Unknown and
  //    unpublished slugs are dropped (the enquiry is saved as a general query).
  const title = input.tourSlug ? await tourTitle(input.tourSlug) : null;

  // 5. The database client. Missing settings mean we cannot save.
  let db;
  try {
    db = getDb();
  } catch (error) {
    throw await cannotSave(error);
  }

  // 6. Save. Only the fields listed here are saved. The unique submission_id
  //    (made by the migration, always there) stops a double click saving twice.
  try {
    const enquiry = await db.enquiry.create({
      data: {
        submissionId: input.submissionId,
        name: input.name,
        // Saved in lower case, so searches and replies are consistent.
        email: input.email.toLowerCase(),
        phone: input.phone,
        travelDate: input.travelDate,
        adults: input.adults,
        children: input.children,
        message: input.message,
        ...(title ? { tourSlug: input.tourSlug, tourTitle: title } : {}),
      },
    });

    // 7. Tell the admin, after the reply has gone to the visitor. notifyAdmin never throws,
    //    and an email problem is only logged: the enquiry is already saved.
    //    Repeats (below) and bots (above) send nothing.
    after(() =>
      notifyAdmin(
        enquiryEmail({
          id: enquiry.id,
          name: enquiry.name,
          email: enquiry.email,
          phone: enquiry.phone,
          travelDate: enquiry.travelDate,
          adults: enquiry.adults,
          children: enquiry.children,
          message: enquiry.message,
          tourSlug: enquiry.tourSlug ?? undefined,
          tourTitle: enquiry.tourTitle ?? undefined,
          receivedAt: enquiry.createdAt,
        }),
        { replyTo: enquiry.email, idempotencyKey: `enquiry/${input.submissionId}` },
      ),
    );

    return { id: enquiry.id, message: SENT_MESSAGE };
  } catch (error) {
    // Same submissionId saved before: a double click, or a retry after a lost reply.
    // The enquiry IS saved, so answer with success.
    // (submission_id is the only unique column a new enquiry can clash on.)
    if (isPrismaError(error, PRISMA_ERRORS.uniqueViolation)) {
      const existing = await db.enquiry.findUnique({ where: { submissionId: input.submissionId }, select: { id: true } }).catch(() => null);
      return { id: existing?.id ?? null, message: SENT_MESSAGE };
    }
    if (isDatabaseDown(error)) throw await cannotSave(error);
    throw error; // anything else → withErrorHandler
  }
}

async function cannotSave(error: unknown): Promise<ApiError> {
  console.error("[enquiry] The database is not available:", error);
  return ApiError.serviceUnavailable(`We couldn't save your query just now. ${await phoneFallback()}`);
}

/**
 * Admin dashboard: how many enquiries are new, and how many in total.
 * Checks the user itself, so a page that forgets its guard still can't read this.
 */
export async function enquiryCounts(user: SessionUser): Promise<{ new: number; total: number }> {
  if (!hasPermission(user, "enquiries:view")) throw ApiError.forbidden();
  const db = getDb();
  const [newCount, total] = await Promise.all([db.enquiry.count({ where: { status: "new" } }), db.enquiry.count()]);
  return { new: newCount, total };
}

// ─── Admin ───────────────────────────────────────────────────────────────────
// Each function checks the user's permission itself: view to read, edit to change.

/** One page of enquiries for the admin list, with a count per status. */
export async function listEnquiries(user: SessionUser, query: ListQuery<EnquiryStatus>): Promise<Paged<AdminEnquiry>> {
  if (!hasPermission(user, "enquiries:view")) throw ApiError.forbidden();
  const db = getDb();
  const where = {
    ...(query.status !== "all" ? { status: query.status } : {}),
    ...containsAny(query.q, ["name", "email", "phone", "tourTitle"]),
  };
  // Declared on its own: Prisma's groupBy types can't be inferred from pagedList's parameter.
  const countByStatus = () => db.enquiry.groupBy({ by: ["status"], _count: { _all: true } });
  return pagedList({
    query,
    statuses: ENQUIRY_STATUS_LIST,
    // Newest first; the id (UUID v7, in time order) breaks ties.
    page: ({ skip, take }) =>
      Promise.all([db.enquiry.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take }), db.enquiry.count({ where })]),
    countByStatus,
    toItem: toAdminEnquiry,
  });
}

/** One enquiry, or 404. */
export async function getEnquiry(user: SessionUser, id: string): Promise<AdminEnquiry> {
  if (!hasPermission(user, "enquiries:view")) throw ApiError.forbidden();
  if (!isUuid(id)) throw ApiError.notFound("No enquiry with this id.");
  const doc = await getDb().enquiry.findUnique({ where: { id } });
  if (!doc) throw ApiError.notFound("No enquiry with this id.");
  return toAdminEnquiry(doc);
}

/** Changes the status and/or the private note. An empty note removes it. */
export async function updateEnquiry(user: SessionUser, id: string, raw: unknown): Promise<AdminEnquiry> {
  if (!hasPermission(user, "enquiries:edit")) throw ApiError.forbidden();
  const parsed = updateEnquiryAdminSchema.safeParse(raw);
  if (!parsed.success) throw ApiError.validation(enquiryAdminErrors(parsed.error));
  if (!isUuid(id)) throw ApiError.notFound("No enquiry with this id.");
  const { status, adminNote } = parsed.data;

  const db = getDb();
  const data: { status?: EnquiryStatus; adminNote?: string | null } = {};
  if (status !== undefined) data.status = status;
  if (adminNote !== undefined) data.adminNote = adminNote || null; // empty → removed

  const before = await db.enquiry.findUnique({ where: { id } });
  if (!before) throw ApiError.notFound("No enquiry with this id.");
  let doc;
  try {
    doc = await db.enquiry.update({ where: { id }, data });
  } catch (error) {
    // Deleted between reading and saving.
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) throw ApiError.notFound("No enquiry with this id.");
    throw error;
  }

  const changes = diffFields(before, doc, ["status", "adminNote"]);
  if (changes.length) await recordAudit(user, { action: "enquiry.update", target: { type: "enquiry", id, label: doc.name }, changes });

  return toAdminEnquiry(doc);
}

type StoredEnquiry = {
  id: string;
  name: string;
  email: string;
  phone: string;
  travelDate: string;
  adults: number;
  children?: number | null;
  message: string;
  tourSlug?: string | null;
  tourTitle?: string | null;
  status: string;
  adminNote?: string | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
};

function toAdminEnquiry(d: StoredEnquiry): AdminEnquiry {
  return {
    id: d.id,
    name: d.name,
    email: d.email,
    phone: d.phone,
    travelDate: d.travelDate,
    adults: d.adults,
    children: d.children ?? 0,
    message: d.message,
    tourSlug: d.tourSlug ?? null,
    tourTitle: d.tourTitle ?? null,
    status: (ENQUIRY_STATUS_LIST as readonly string[]).includes(d.status) ? (d.status as EnquiryStatus) : "new",
    adminNote: d.adminNote ?? "",
    createdAt: (d.createdAt ?? new Date(0)).toISOString(),
    updatedAt: (d.updatedAt ?? d.createdAt ?? new Date(0)).toISOString(),
  };
}
