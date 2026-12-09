import "server-only";
import { UnrecoverableError, Worker, type Job } from "bullmq";
import type { Redis } from "ioredis";
import type { QueueEnv } from "@/config/server-env";
import { PermanentEmailError, sendBookingEmail } from "@/features/bookings/server/booking-emails";
import { expireHold, runSweep } from "@/features/bookings/server/booking-jobs";
import { QUEUE_NAMES, type JobData, type QueueName } from "./jobs";
import { getQueue } from "./queues";
import { createRedis, redisHost } from "./redis";

/**
 * The worker's side of the queue: runs the jobs the website adds. Started by
 * `npm run worker` (scripts/worker.ts), as its own process next to the website.
 *
 * Each job's work lives in a handler below. A job name with no handler fails at once
 * (no retries): it means the website is newer than this worker, which must be restarted.
 */
type Handler = (job: Job) => Promise<unknown>;

const ping: Handler = async (job) => ({ pong: true, sentAt: (job.data as { sentAt: string }).sentAt });

/** True on the job's last try (its failure then is final). */
const lastTry = (job: Job) => job.attemptsMade + 1 >= (job.opts.attempts ?? 1);

const sendEmailJob: Handler = async (job) => {
  const { type, ref, resend } = job.data as JobData<"emails", "send">;
  try {
    return await sendBookingEmail(type, ref, { lastTry: lastTry(job), resend });
  } catch (err) {
    if (err instanceof PermanentEmailError) throw new UnrecoverableError(err.message);
    throw err;
  }
};

const HANDLERS: Record<QueueName, Record<string, Handler>> = {
  emails: { send: sendEmailJob, ping },
  bookings: {
    "expire-hold": (job) => expireHold((job.data as JobData<"bookings", "expire-hold">).ref),
    sweep: () => runSweep(),
    ping,
  },
};

/** How often the sweep runs (BOOKING_AND_PAYMENT.md 7c, phase 4). */
const SWEEP_EVERY_MS = 5 * 60_000;

/** Emails wait on Resend, so a few run side by side. Booking jobs touch stock: one at a time. */
const CONCURRENCY: Record<QueueName, number> = { emails: 5, bookings: 1 };

async function registerSweep(env: QueueEnv): Promise<void> {
  const queue = getQueue("bookings");
  if (!queue) return;
  try {
    await queue.upsertJobScheduler("sweep", { every: SWEEP_EVERY_MS }, { name: "sweep", data: {} });
    console.info(`[worker] Sweep runs every ${SWEEP_EVERY_MS / 60_000} minutes.`);
  } catch (err) {
    // Redis down at start: try again shortly, so the sweep is never left unscheduled.
    console.warn(`[worker] Could not schedule the sweep on ${redisHost(env)} (${err instanceof Error ? err.message : String(err)}); trying again in 30 s.`);
    setTimeout(() => void registerSweep(env), 30_000);
  }
}

export type RunningWorkers = { close: () => Promise<void> };

export function startWorkers(env: QueueEnv): RunningWorkers {
  const redis: Redis = createRedis(env, "worker");
  const workers = QUEUE_NAMES.map((name) => {
    const worker = new Worker(
      name,
      async (job) => {
        const handler = HANDLERS[name][job.name];
        if (!handler) throw new UnrecoverableError(`No handler for ${name}/${job.name}. Restart the worker after updating.`);
        return handler(job);
      },
      { connection: redis, prefix: env.QUEUE_PREFIX, concurrency: CONCURRENCY[name] },
    );
    worker.on("completed", (job, result) =>
      console.info(`[worker] done   ${name}/${job.name} ${job.id}${typeof result === "string" ? `: ${result}` : ""}`),
    );
    worker.on("failed", (job, err) => {
      if (!job) return console.error(`[worker] failed ${name}: ${err.message}`);
      const tries = `try ${job.attemptsMade}/${job.opts.attempts ?? 1}`;
      console.warn(`[worker] failed ${name}/${job.name} ${job.id} (${tries}): ${err.message}`);
    });
    // Connection errors are reported once by redis.ts.
    worker.on("error", () => {});
    return worker;
  });

  // The sweep's schedule lives in Redis. Setting it on every start is safe (same id →
  // updated, not doubled), and BullMQ runs each 5-minute slot once even with two workers.
  void registerSweep(env);

  console.info(`[worker] Running ${QUEUE_NAMES.join(", ")} on Redis ${redisHost(env)}, prefix "${env.QUEUE_PREFIX}". Ctrl+C to stop.`);

  return {
    // Lets the jobs in hand finish, then disconnects. A job cut off by a crash instead is
    // picked up again by BullMQ once it notices (its lock runs out).
    async close() {
      await Promise.all(workers.map((w) => w.close()));
      await redis.quit().catch(() => redis.disconnect());
    },
  };
}
