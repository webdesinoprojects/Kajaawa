"use client";

import { useEffect, useRef } from "react";
import { FieldShell, fieldId, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { inputClass } from "@/features/admin-shell/components/ui";

/**
 * "Main destination" on the tour, blog and attraction forms: the one destination in the page's
 * breadcrumb (Home > Destinations > Delhi > Tours > …). Lists only the ticked ones, with one
 * always selected (user, 1 Jan 2027; before, a "First ticked" choice stood for none chosen).
 *
 * One saved without a choice shows the first ticked one, as the website uses. Ticking more keeps
 * the one shown; unticking it moves to the first one left. Only a change of the ticks writes
 * it, so just opening a form never leaves unsaved changes.
 */
export function MainDestinationSelect({
  path = ["mainDestination"],
  destinations,
  ticked,
  current,
  hint = "The destination in this page's breadcrumb, e.g. Home › Destinations › Delhi › Tours. Only ticked destinations can be chosen.",
}: {
  /** Where it is stored. */
  path?: Path;
  /** Every destination, as the Destinations ticks list them. */
  destinations: readonly { value: string; label: string }[];
  /** The ticked destinations, in order. */
  ticked: readonly string[];
  /** The saved main destination, if any. */
  current: string | undefined;
  hint?: string;
}) {
  const { set, errors, disabled } = useEditor();
  const id = fieldId(path);
  const error = errors[path.join(".")];
  const shown = current && ticked.includes(current) ? current : ticked[0];
  const ticks = ticked.join();
  const seen = useRef({ ticks, shown });

  useEffect(() => {
    const before = seen.current;
    const kept = before.ticks !== ticks && before.shown && ticked.includes(before.shown) ? before.shown : shown;
    seen.current = { ticks, shown: kept };
    if (before.ticks !== ticks && kept !== current) set(path, kept);
  });

  return (
    <FieldShell id={id} label="Main destination" hint={hint} error={error}>
      <select id={id} value={shown ?? ""} disabled={disabled || !ticked.length} onChange={(e) => set(path, e.target.value)} aria-invalid={Boolean(error)} className={`${inputClass(Boolean(error))} appearance-auto`}>
        {ticked.length ? null : <option value="">Tick a destination first</option>}
        {ticked.map((slug) => (
          <option key={slug} value={slug}>
            {destinations.find((d) => d.value === slug)?.label ?? slug}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}
