import "server-only";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { isPostgresDown, isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import { ApiError } from "./api-error";
import { apiFailure } from "./api-response";

/**
 * Next.js version of Express's asyncHandler. There is no `next(err)` in
 * Next.js route handlers, so this wrapper catches the error itself and
 * returns the standard error response.
 *
 *   export const GET = withErrorHandler(async (request, { params }) => {
 *     const tour = await getTour((await params).slug); // may throw ApiError.notFound()
 *     return apiSuccess(tour);
 *   });
 */

export function withErrorHandler<Ctx>(
  handler: (request: Request, context: Ctx) => Promise<Response>,
): (request: Request, context: Ctx) => Promise<Response> {
  return async (request, context) => {
    try {
      return await handler(request, context);
    } catch (error) {
      unstable_rethrow(error); // redirect() and notFound() work by throwing; let Next.js handle them
      return toErrorResponse(error, request);
    }
  };
}

/** Turns any thrown value into the standard error response. */
export function toErrorResponse(error: unknown, request?: Request): Response {
  // 1. Errors we threw on purpose.
  if (error instanceof ApiError) {
    return apiFailure(error.statusCode, error.code, error.message, error.fields, error.retryAfterSec);
  }

  // 2. zod validation (works for both `zod` and `zod/mini` schemas).
  if (error instanceof z.core.$ZodError) {
    return apiFailure(422, "VALIDATION_ERROR", "Please check the highlighted fields.", zodFields(error));
  }

  // 3. A unique value already used (Prisma P2002) that the service didn't handle itself.
  //    Services turn the expected ones into clear messages (a used email, a used address).
  if (isPrismaError(error, PRISMA_ERRORS.uniqueViolation)) {
    return apiFailure(409, "CONFLICT", "Already exists");
  }

  // 4. The row to change or delete no longer exists (Prisma P2025), if the service didn't handle it.
  if (isPrismaError(error, PRISMA_ERRORS.notFound)) {
    return apiFailure(404, "NOT_FOUND", "Not found");
  }

  // 5. Malformed JSON body from `await request.json()`.
  if (error instanceof SyntaxError) {
    return apiFailure(400, "BAD_REQUEST", "Request body is not valid JSON");
  }

  // Everything below is logged; the details are never sent to the client.
  console.error(`[api] ${request?.method ?? ""} ${request ? new URL(request.url).pathname : ""}`, error);

  // 6. PostgreSQL cannot be reached.
  if (isDatabaseDown(error)) {
    const down = ApiError.serviceUnavailable();
    return apiFailure(down.statusCode, down.code, down.message);
  }

  // 7. Anything else is a bug.
  return apiFailure(500, "INTERNAL_ERROR", "Something went wrong. Please try again.");
}

function zodFields(error: z.core.$ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_root";
    if (!(key in fields)) fields[key] = issue.message; // first message per field wins
  }
  return fields;
}

/** True when the database (PostgreSQL) could not be reached: answer 503, not 500. */
export function isDatabaseDown(error: unknown): boolean {
  return isPostgresDown(error);
}
