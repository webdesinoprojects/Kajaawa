import "server-only";

/** A UUID in its usual text form (any version). Every table's `id` is one. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * True when `id` can be a row id. Check ids that come from a URL before querying:
 * PostgreSQL refuses a malformed UUID with an error, and the reply should be a
 * plain 404 instead.
 */
export function isUuid(id: string): boolean {
  return UUID.test(id);
}
