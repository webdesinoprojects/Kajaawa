"use client";

import { Select } from "@/features/admin-shell/components/form-kit";

/**
 * "Main destination" on the tour and experience forms: the one destination in the page's
 * breadcrumb (Home > Destinations > Delhi > Tours > …), picked from the ticked ones.
 * Left empty, the first ticked destination is used. A choice that is no longer ticked
 * stays listed (marked) so the form shows what is saved; the website then ignores it.
 */
export function MainDestinationSelect({
  destinations,
  ticked,
  current,
  hint = "The destination in this page's breadcrumb, e.g. Home › Destinations › Delhi › Tours. Only ticked destinations can be chosen.",
}: {
  /** Every destination, as the Destinations ticks list them. */
  destinations: readonly { value: string; label: string }[];
  /** The ticked destinations, in order. */
  ticked: readonly string[];
  /** The saved main destination, if any. */
  current: string | undefined;
  hint?: string;
}) {
  const labelOf = (slug: string) => destinations.find((d) => d.value === slug)?.label ?? slug;
  const options = ticked.map((slug) => ({ value: slug, label: labelOf(slug) }));
  if (current && !ticked.includes(current)) options.push({ value: current, label: `${labelOf(current)} (not ticked, not used)` });

  return (
    <Select
      path={["mainDestination"]}
      label="Main destination"
      optional
      emptyLabel={ticked.length ? `First ticked (${labelOf(ticked[0])})` : "First ticked"}
      options={options}
      hint={hint}
    />
  );
}
