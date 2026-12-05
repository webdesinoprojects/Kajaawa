import { connection } from "next/server";
import { getDb } from "@/server/db/prisma";
import { ApiError } from "@/server/utils/api-error";
import { apiSuccess } from "@/server/utils/api-response";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/**
 * GET /api/health/ — checks the server is up and PostgreSQL answers.
 * Open http://localhost:3000/api/health/ in the browser to test the connection.
 */
export const GET = withErrorHandler(async () => {
  await connection(); // run on every request, never prerendered at build time

  try {
    // The smallest real query: proves the connection and the tables are there.
    await getDb().adminUser.count();
    return apiSuccess({ database: "connected" }, "Server is healthy");
  } catch (error) {
    console.error("[health] PostgreSQL connection failed:", error);
    throw ApiError.serviceUnavailable("Database not connected");
  }
});
