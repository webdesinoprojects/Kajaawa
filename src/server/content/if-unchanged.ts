import "server-only";
import { isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import { ApiError } from "@/server/utils/api-error";

/**
 * Publishing checks the record as it was read. The update asks for that same `updatedAt`, so a
 * half-filled save made in between can't be published unchecked: it is refused here (409).
 */
export async function ifUnchanged<T>(what: string, update: Promise<T>): Promise<T> {
  try {
    return await update;
  } catch (error) {
    // Saved or deleted since it was read.
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) throw ApiError.conflict(`Someone else changed this ${what} just now. Reload the page and try again.`);
    throw error;
  }
}
