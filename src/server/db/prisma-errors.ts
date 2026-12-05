import "server-only";

/**
 * Prisma's error codes that the services handle themselves.
 * Full list: https://www.prisma.io/docs/orm/reference/error-reference
 */
export const PRISMA_ERRORS = {
  /** A unique value is already used (an email, a slug, a form's submissionId). */
  uniqueViolation: "P2002",
  /** update/delete found no row with that id (deleted in the meantime). */
  notFound: "P2025",
} as const;

type PrismaErrorCode = (typeof PRISMA_ERRORS)[keyof typeof PRISMA_ERRORS];

/** True when `error` is a Prisma error with this code. */
export function isPrismaError(error: unknown, code: PrismaErrorCode): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === code;
}

/**
 * Prisma's "can't talk to the database" codes: P1000 login refused, P1001 not
 * reachable (unknown host, refused), P1002 timed out, P1008 operation timed out,
 * P1017 the server closed the connection.
 */
const CONNECTION_CODES = new Set(["P1000", "P1001", "P1002", "P1008", "P1017"]);

/**
 * True when PostgreSQL could not be reached, so the request can answer 503
 * ("try again soon") instead of 500. Checked on 5 Dec 2026 against a bad host,
 * a refused port and an unreachable address: the first two come as Prisma P1001,
 * a connection timeout comes straight from the `pg` driver with no code.
 */
export function isPostgresDown(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const code = (error as { code?: unknown }).code;
  if (typeof code === "string" && CONNECTION_CODES.has(code)) return true;
  const message = error instanceof Error ? error.message : "";
  return /Connection terminated due to connection timeout|timeout exceeded when trying to connect/i.test(message);
}
