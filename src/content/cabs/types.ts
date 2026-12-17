/**
 * The six fixed kinds of trip a cab was filtered by before 17 Dec 2026. Since then the
 * list is editable ("Trip types", Admin → Themes: `themeListsSchema.cabs`), which starts
 * with these six, with the same ids; a cab page ticks its own types. What stays: the starting
 * list, and the older single `cabType` the live site's older code reads (TODO.md: remove
 * after deploy). Client-safe (no server imports).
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

