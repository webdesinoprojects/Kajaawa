import "server-only";
import { isDeepStrictEqual } from "node:util";
import type { AuditChange } from "@/features/audit/audit.types";

/**
 * What changed in a content record (an experience, a destination…), one entry per
 * top-level field, for the audit log. Text and numbers show before → after; lists
 * that changed size show their size; other nested edits are listed as "edited".
 */
export function contentChanges(before: Record<string, unknown> | null | undefined, after: Record<string, unknown>): AuditChange[] {
  const keys = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after)])];
  return keys.flatMap((field): AuditChange[] => {
    const b = before?.[field];
    const a = after[field];
    if (isDeepStrictEqual(b, a)) return [];
    if (isPlain(b) && isPlain(a)) return [{ field, before: plain(b), after: plain(a) }];
    if (Array.isArray(b) && Array.isArray(a) && b.length !== a.length) {
      return [{ field, before: count(b.length), after: count(a.length) }];
    }
    return [{ field, before: null, after: "edited" }];
  });
}

const isPlain = (v: unknown) => v === undefined || v === null || ["string", "number", "boolean"].includes(typeof v);
const plain = (v: unknown) => (v === undefined || v === null || v === "" ? null : String(v));
const count = (n: number) => `${n} item${n === 1 ? "" : "s"}`;
