/**
 * The job worker (BOOKING_AND_PAYMENT.md 7c): sends the booking emails, expires unpaid
 * holds and runs the sweep. Runs as its own process next to the website:
 *
 *   npm run dev       (one terminal)
 *   npm run worker    (another terminal)
 *
 * On the server it is kept alive by pm2 next to `next start`. Reads REDIS_URL,
 * QUEUE_PREFIX, DATABASE_URL and the email settings from .env.local (or .env), like the app.
 * Ctrl+C (or a pm2 restart) lets the jobs in hand finish first.
 */
import { existsSync } from "node:fs";

async function main(): Promise<void> {
  // Load the same settings file as the app, before any app code reads them.
  for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

  const { getQueueEnv } = await import("@/config/server-env");
  const { startWorkers } = await import("@/server/queue/worker");

  const env = getQueueEnv();
  if (!env) {
    console.error("The worker needs REDIS_URL in .env.local, e.g. REDIS_URL=redis://127.0.0.1:6379");
    process.exit(1);
  }

  const running = startWorkers(env);

  let stopping = false;
  const stop = async (signal: string) => {
    if (stopping) {
      console.warn("[worker] Forced stop.");
      process.exit(1);
    }
    stopping = true;
    console.info(`[worker] ${signal}: finishing the jobs in hand… (press again to force)`);
    await running.close();
    console.info("[worker] Stopped.");
    process.exit(0);
  };
  process.on("SIGINT", () => void stop("SIGINT"));
  process.on("SIGTERM", () => void stop("SIGTERM"));
}

main().catch((error: unknown) => {
  console.error("[worker] Could not start:", error);
  process.exit(1);
});
