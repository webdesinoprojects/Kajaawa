import "server-only";
import { Queue, type JobsOptions } from "bullmq";
import type { Redis } from "ioredis";
import { getQueueEnv } from "@/config/server-env";
import { DEFAULT_JOB_OPTIONS, type JobData, type JobName, type QueueName } from "./jobs";
import { createRedis } from "./redis";

/**
 * The website's side of the queue: adding jobs. One shared Redis connection and one
 * `Queue` per name, made on first use. `next dev` reloads this file after each edit, so
 * they are kept on `globalThis`, like the database client.
 */
type Producer = { redis: Redis; queues: Map<QueueName, Queue> };

const store = globalThis as typeof globalThis & { __kajaawaQueue?: Producer | null };

function getProducer(): Producer | null {
  if (store.__kajaawaQueue !== undefined) return store.__kajaawaQueue;
  const env = getQueueEnv();
  store.__kajaawaQueue = env ? { redis: createRedis(env, "producer"), queues: new Map() } : null;
  return store.__kajaawaQueue;
}

export function getQueue(name: QueueName): Queue | null {
  const producer = getProducer();
  const env = getQueueEnv();
  if (!producer || !env) return null;
  let queue = producer.queues.get(name);
  if (!queue) {
    queue = new Queue(name, {
      connection: producer.redis,
      prefix: env.QUEUE_PREFIX,
      defaultJobOptions: DEFAULT_JOB_OPTIONS[name],
    });
    // A Queue re-emits its connection's errors; redis.ts already reports them once.
    queue.on("error", () => {});
    producer.queues.set(name, queue);
  }
  return queue;
}

/** How long the website waits for Redis before giving up on a job. */
const ADD_TIMEOUT_MS = 3_000;

/**
 * Adds a job and says whether it worked. **Never throws and never waits long**: when
 * Redis is off or down, the caller (a booking, a payment) carries on, and the sweep
 * picks up whatever was missed from the database.
 *
 * `replaceFinished`: a finished job stays in Redis under its id (failed 30 days, done
 * 1 day), and while it is there, adding the same id again does nothing. With this set, a
 * failed or done job with the same id is removed first, so the work really runs again.
 * The sweep uses it only when the database says the work was not done (the database is
 * the truth); a job still waiting or running is left alone.
 */
export async function addJob<Q extends QueueName, N extends JobName<Q>>(
  queueName: Q,
  name: N,
  data: JobData<Q, N>,
  opts?: JobsOptions & { replaceFinished?: boolean },
): Promise<boolean> {
  const queue = getQueue(queueName);
  if (!queue) return false;
  // Redis is known to be down (it was reachable before, or never answered): don't wait
  // again for every job. A fresh connection that is still connecting gets the timeout.
  const status = store.__kajaawaQueue?.redis.status;
  if (status === "reconnecting" || status === "close" || status === "end") {
    console.warn(`[queue] Skipped ${queueName}/${name}${opts?.jobId ? ` (${opts.jobId})` : ""}: Redis is down.`);
    return false;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const { replaceFinished, ...jobOpts } = opts ?? {};
    const add = async () => {
      if (replaceFinished && jobOpts.jobId) {
        const old = await queue.getJob(jobOpts.jobId);
        if (old && ((await old.isFailed()) || (await old.isCompleted()))) await old.remove();
      }
      await queue.add(name, data, jobOpts);
    };
    await Promise.race([
      add(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`no answer from Redis in ${ADD_TIMEOUT_MS / 1000} s`)), ADD_TIMEOUT_MS);
      }),
    ]);
    return true;
  } catch (err) {
    const id = opts?.jobId ? ` (${opts.jobId})` : "";
    console.warn(`[queue] Could not add ${queueName}/${name}${id}: ${err instanceof Error ? err.message : String(err)}`);
    return false;
  } finally {
    clearTimeout(timer);
  }
}
