/**
 * Checks the job queue end to end: Redis answers, and a running worker picks up a test
 * job on each queue (BOOKING_AND_PAYMENT.md 7c).
 *
 *   npm run queue:check
 *
 * Start `npm run worker` first. Exits 0 when both queues answered, 1 otherwise.
 * Also lists how many jobs wait, are delayed or have failed, per queue.
 */
import { existsSync } from "node:fs";

const WAIT_MS = 10_000;

async function main(): Promise<number> {
  for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

  const { getQueueEnv } = await import("@/config/server-env");
  const { getQueue } = await import("@/server/queue/queues");
  const { QUEUE_NAMES } = await import("@/server/queue/jobs");
  const { redisHost } = await import("@/server/queue/redis");

  const env = getQueueEnv();
  if (!env) return 1;
  console.log(`Redis ${redisHost(env)}, prefix "${env.QUEUE_PREFIX}"`);

  let ok = true;
  for (const name of QUEUE_NAMES) {
    const queue = getQueue(name)!;
    try {
      await queue.waitUntilReady();
      const job = await queue.add("ping", { sentAt: new Date().toISOString() }, { removeOnComplete: true, removeOnFail: true });
      const started = Date.now();
      let state = await job.getState();
      while (state !== "completed" && state !== "unknown" && Date.now() - started < WAIT_MS) {
        await new Promise((r) => setTimeout(r, 200));
        state = await job.getState();
      }
      const counts = await queue.getJobCounts("wait", "active", "delayed", "failed");
      const summary = `waiting ${counts.wait}, active ${counts.active}, delayed ${counts.delayed}, failed ${counts.failed}`;
      // "unknown" = already removed, which only happens after it completed (removeOnComplete).
      if (state === "completed" || state === "unknown") {
        console.log(`  ${name}: worker answered in ${Date.now() - started} ms (${summary})`);
      } else {
        ok = false;
        await job.remove().catch(() => {});
        console.log(`  ${name}: NO worker answered in ${WAIT_MS / 1000} s. Is \`npm run worker\` running? (${summary})`);
      }
    } catch (err) {
      ok = false;
      console.log(`  ${name}: Redis error: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return ok ? 0 : 1;
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error("Queue check failed:", error);
    process.exit(1);
  },
);
