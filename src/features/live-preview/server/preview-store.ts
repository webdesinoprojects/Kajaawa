import "server-only";

/**
 * What staff are previewing right now: unsaved editor data, in memory only (never the
 * database, never a cache the website reads). Each entry belongs to one logged-in person and is
 * dropped after 30 minutes without a change, so a restart or an old entry only means the editor
 * sends it again. One server process holds it (ecosystem.config.cjs runs one).
 */
type Entry = { data: unknown; at: number };

const KEEP_MS = 30 * 60_000;
/** At most this many at once; the oldest goes first. A tour is about 30 KB. */
const MAX_ENTRIES = 40;

const store = globalThis as typeof globalThis & { __kajaawaPreviews?: Map<string, Entry> };
const entries = () => (store.__kajaawaPreviews ??= new Map());

const keyOf = (userId: string, kind: string, id: string) => `${userId}:${kind}:${id}`;

export const PREVIEW_ID = /^[a-z0-9-]{8,64}$/;

export function putPreview(userId: string, kind: string, id: string, data: unknown): void {
  const map = entries();
  const now = Date.now();
  for (const [key, e] of map) if (now - e.at > KEEP_MS) map.delete(key);
  const key = keyOf(userId, kind, id);
  map.delete(key); // re-added last, so the first key is always the oldest
  map.set(key, { data, at: now });
  while (map.size > MAX_ENTRIES) map.delete(map.keys().next().value!);
}

export function readPreview<T>(userId: string, kind: string, id: string): T | null {
  const e = entries().get(keyOf(userId, kind, id));
  return e && Date.now() - e.at <= KEEP_MS ? (e.data as T) : null;
}
