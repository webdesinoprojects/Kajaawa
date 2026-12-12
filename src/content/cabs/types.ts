/**
 * The kinds of cab, one shared list for every destination's Cabs page filter chips.
 * A cab page gets its kind once: automatically from Cab fares (a route is Outstation,
 * an airport transfer is Airport transfers, an hourly city is Hourly rentals), or the
 * "Cab type" chosen on the cab page, which wins. Client-safe (no server imports).
 */
export const CAB_TYPES = [
  { id: "outstation", label: "Outstation" },
  { id: "airport", label: "Airport transfers" },
  { id: "sightseeing", label: "Day sightseeing" },
  { id: "hourly", label: "Hourly rentals" },
  { id: "shared", label: "Shared cabs" },
  { id: "groups", label: "Group travel" },
] as const;

export type CabTypeId = (typeof CAB_TYPES)[number]["id"];

export const CAB_TYPE_IDS = CAB_TYPES.map((t) => t.id) as [CabTypeId, ...CabTypeId[]];

export const cabTypeLabel = (id: string | null | undefined) => CAB_TYPES.find((t) => t.id === id)?.label ?? null;
