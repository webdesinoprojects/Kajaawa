/**
 * Half-filled drafts (client request, 31 Dec 2026): a draft may be saved while required boxes are
 * still empty; publishing checks everything. Safe for the browser.
 *
 * The data is read with the content type's own strict schema, with stand-ins in the empty boxes, so
 * everything that *is* filled in is checked and defaulted as always. Then the empty boxes are put
 * back. Anything else that is wrong (a text that is too long, a bad address) still stops the save.
 */
import { z } from "zod";

type Key = string | number;
type Issue = z.core.$ZodIssue;

export type DraftCheck<T> = { ok: true; data: T; /** Nothing is missing: it could be published. */ complete: boolean } | { ok: false; /** Only what stops the draft, not every empty box. */ error: z.ZodError };

type Options = {
  /** Fields even a draft needs ("title"). */
  always?: readonly string[];
  /**
   * A stand-in for a filled-in value that only clashes with its neighbours while the form is
   * unfinished (two new price rows for the same group size). undefined = it stops the save.
   */
  unfinished?: (path: string, value: unknown) => unknown;
};

/** Tried in turn until one is accepted: any text, a photo or link address, an address part, a date. `n` keeps them different. */
const TEXTS: readonly ((n: number) => string)[] = [(n) => `…${n}`, (n) => `/wp-content/uploads/${n}.jpg`, (n) => `a${n}`, () => "2000-01-01"];
/** Filling a list can show what its new item needs, and a text can take a few tries. */
const MAX_ROUNDS = 12;

export const isBlank = (value: unknown): boolean =>
  value === undefined || value === null || (typeof value === "number" && Number.isNaN(value)) || (typeof value === "string" && !value.trim()) || (Array.isArray(value) && !value.length);

export function checkDraft<T>(schema: z.ZodType<T>, raw: unknown, { always = [], unfinished }: Options = {}): DraftCheck<T> {
  const first = schema.safeParse(raw);
  if (first.success) return { ok: true, data: first.data, complete: true };

  const filled: unknown = structuredClone(raw);
  const replaced: { path: Key[]; was: unknown }[] = [];
  /** How many stand-ins each box has had. */
  const tries = new Map<string, number>();
  let error = first.error;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const done = new Set<string>();
    const stoppers: Issue[] = [];
    for (const issue of error.issues) {
      const path = issue.path as Key[];
      const key = path.join(".");
      if (done.has(key)) continue; // one box can break two rules at once
      done.add(key);
      const was = valueAt(filled, path);
      const tried = tries.get(key) ?? 0;
      const ours = tried > 0;
      const standIn = !path.length || always.includes(key) ? undefined : isBlank(was) || ours ? standInFor(issue, was, tried, replaced.length) : unfinished?.(key, was);
      if (standIn === undefined || !put(filled, path, standIn)) {
        stoppers.push(issue);
        continue;
      }
      if (!ours) replaced.push({ path, was });
      tries.set(key, tried + 1);
    }
    if (stoppers.length) return { ok: false, error: new z.ZodError(stoppers) };
    const next = schema.safeParse(filled);
    if (next.success) {
      for (const { path, was } of replaced.reverse()) put(next.data, path, was);
      return { ok: true, data: next.data, complete: false };
    }
    error = next.error;
  }
  return { ok: false, error };
}

function standInFor(issue: Issue, now: unknown, tried: number, n: number): unknown {
  const text = TEXTS[tried]?.(n);
  switch (issue.code) {
    case "too_small":
      return issue.origin === "string" ? text : issue.origin === "array" && !tried ? [null] : undefined;
    case "invalid_format":
      return text;
    case "invalid_type":
      return { string: text, number: 1, array: [], object: {}, boolean: false }[issue.expected as string];
    case "invalid_value":
      return issue.values[0];
    case "custom":
      // A check between fields: about a text box, a photo not chosen (null), or a number ("Enter the advance percentage.").
      return typeof now === "string" ? text : now === null ? {} : tried ? undefined : 1;
    default:
      return undefined;
  }
}

const holderOf = (data: unknown, path: Key[]) => valueAt(data, path.slice(0, -1)) as Record<Key, unknown> | undefined;

function valueAt(data: unknown, path: Key[]): unknown {
  return path.reduce<unknown>((at, key) => (at as Record<Key, unknown> | null | undefined)?.[key], data);
}

function put(data: unknown, path: Key[], value: unknown): boolean {
  let holder = holderOf(data, path);
  // A group of boxes nobody has touched yet isn't in the data at all ("cab.seats").
  if (holder === undefined && path.length > 1 && put(data, path.slice(0, -1), {})) holder = holderOf(data, path);
  if (!holder || typeof holder !== "object") return false;
  const key = path[path.length - 1]!;
  if (value === undefined) delete holder[key];
  else holder[key] = value;
  return true;
}
