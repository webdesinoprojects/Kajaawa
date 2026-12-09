import "server-only";
import { Redis } from "ioredis";
import type { QueueEnv } from "@/config/server-env";

/**
 * Redis connections for the job queue.
 *
 * - "producer": the website adding jobs. Never waits for a missing Redis: commands fail
 *   at once (no offline buffer), so a booking request can't hang on it.
 * - "worker": `npm run worker`. Waits and reconnects as long as it takes, which is what
 *   BullMQ needs for its blocking reads (`maxRetriesPerRequest: null`).
 */
export type RedisRole = "producer" | "worker";

export function createRedis(env: QueueEnv, role: RedisRole): Redis {
  const redis = new Redis(env.REDIS_URL, {
    connectionName: `kajaawa-${role}`,
    connectTimeout: 3_000,
    // Reconnect forever: 1 s, 2 s, … at most 10 s apart.
    retryStrategy: (times) => Math.min(times * 1_000, 10_000),
    ...(role === "producer" ? { enableOfflineQueue: false, maxRetriesPerRequest: 1 } : { maxRetriesPerRequest: null }),
  });

  // Without a listener ioredis prints every failed reconnect. Say it once per outage
  // (per role: BullMQ may open more than one connection from these settings).
  redis.on("error", (err: Error & { code?: string }) => {
    if (downRoles.has(role)) return;
    downRoles.add(role);
    console.warn(`[queue] Redis at ${redisHost(env)} unreachable (${role}): ${err.code || err.message || err.name}`);
  });
  redis.on("ready", () => {
    if (downRoles.delete(role)) console.info(`[queue] Redis at ${redisHost(env)} is back (${role}).`);
  });
  return redis;
}

const downRoles = new Set<RedisRole>();

/** host:port only. The URL may hold a password, which must never be logged. */
export function redisHost(env: QueueEnv): string {
  try {
    const url = new URL(env.REDIS_URL);
    return `${url.hostname}:${url.port || "6379"}`;
  } catch {
    return "(bad REDIS_URL)";
  }
}
