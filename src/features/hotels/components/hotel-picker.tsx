"use client";

/**
 * The hotels at one stop of a tour package (16 Dec 2026): picked from Admin → Hotels instead of
 * typed. Type a few letters to find a hotel. Picked hotels show as chips, in the order picked
 * (the order on the page); a cross removes one. Stores the hotels' slugs at `path`.
 *
 * Filters (client request, 18 Dec 2026): Town (starts on the stay's own town), Stars and Type
 * narrow the search list only; picked hotels always stay as chips. With Town on "Any", the
 * stay's own town's hotels come first, as before.
 */
import { useId, useState } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { HOTEL_TYPES, type HotelType } from "@/content/hotels/schema";
import { ChipPicker } from "@/features/admin-shell/components/chip-picker";
import type { Path } from "@/features/admin-shell/components/form-kit";
import { inputClass } from "@/features/admin-shell/components/ui";

/** A hotel the picker offers (Admin → Hotels). */
export type HotelChoice = { slug: string; name: string; place: string; draft: boolean; photos: boolean; stars: number | null; type: HotelType };

const norm = (s: string) => s.trim().toLowerCase();
const typeLabel = (t: HotelType) => HOTEL_TYPES.find((x) => x.id === t)?.label ?? "";

/** "any", "1"–"5", or "none" (no stars set). */
type StarsFilter = "any" | "1" | "2" | "3" | "4" | "5" | "none";

export function HotelPicker({ path, place, hotels }: { path: Path; place: string; hotels: readonly HotelChoice[] }) {
  const uid = useId();
  const here = norm(place);
  const bySlug = new Map(hotels.map((h) => [h.slug, h]));
  // Every town that has hotels, A–Z, with how many.
  const towns = [...hotels.reduce((m, h) => m.set(norm(h.place), { name: h.place, count: (m.get(norm(h.place))?.count ?? 0) + 1 }), new Map<string, { name: string; count: number }>())]
    .map(([key, v]) => ({ key, ...v }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const ownTown = towns.some((t) => t.key === here) ? here : "";

  // Town starts on the stay's own town, and follows it when the stay's town is changed.
  const [town, setTown] = useState(ownTown);
  const [seenTown, setSeenTown] = useState(ownTown);
  if (seenTown !== ownTown) {
    setSeenTown(ownTown);
    setTown(ownTown);
  }
  const [stars, setStars] = useState<StarsFilter>("any");
  const [type, setType] = useState<HotelType | "any">("any");

  const keep = (slug: string) => {
    const h = bySlug.get(slug);
    if (!h) return false;
    if (town && norm(h.place) !== town) return false;
    if (stars === "none" ? h.stars !== null : stars !== "any" && h.stars !== Number(stars)) return false;
    return type === "any" || h.type === type;
  };

  const select = `${inputClass(false)} h-10 px-3 text-[0.92rem]`;
  const controls = (
    <div className="flex max-w-2xl flex-col gap-1.5">
      <p className="text-[0.82rem] font-medium text-moss">Narrow the list</p>
      <div className="grid gap-2.5 [grid-template-columns:repeat(auto-fit,minmax(9.5rem,1fr))]">
      <label htmlFor={`${uid}-town`} className="flex flex-col gap-1 text-[0.78rem] text-moss">
        Town
        <select id={`${uid}-town`} value={town} onChange={(e) => setTown(e.target.value)} className={select}>
          <option value="">Any town</option>
          {towns.map((t) => (
            <option key={t.key} value={t.key}>
              {t.name} ({t.count})
            </option>
          ))}
        </select>
      </label>
      <label htmlFor={`${uid}-stars`} className="flex flex-col gap-1 text-[0.78rem] text-moss">
        Stars
        <select id={`${uid}-stars`} value={stars} onChange={(e) => setStars(e.target.value as StarsFilter)} className={select}>
          <option value="any">Any stars</option>
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={String(n)}>
              {"★".repeat(n)} {n} star{n === 1 ? "" : "s"}
            </option>
          ))}
          <option value="none">No stars set</option>
        </select>
      </label>
      <label htmlFor={`${uid}-type`} className="flex flex-col gap-1 text-[0.78rem] text-moss">
        Type
        <select id={`${uid}-type`} value={type} onChange={(e) => setType(e.target.value as HotelType | "any")} className={select}>
          <option value="any">Any type</option>
          {HOTEL_TYPES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </label>
      </div>
    </div>
  );

  return (
    <ChipPicker
      path={path}
      label="Hotels"
      noun="hotel"
      oneRow
      choices={hotels.map((h) => ({ slug: h.slug, name: h.name, detail: [h.place, h.stars ? `${h.stars}★` : "", typeLabel(h.type)].filter(Boolean).join(" · "), draft: h.draft }))}
      searchFilter={(c) => keep(c.slug)}
      controls={controls}
      // With Town on "Any": this stop's town first, then the rest; each A–Z (the list comes sorted).
      first={here && !town ? (c) => norm(bySlug.get(c.slug)?.place ?? "") === here : undefined}
      chipNote={(c) => (c.draft ? "draft: shown as its name" : !bySlug.get(c.slug)?.photos ? "no photos yet" : "")}
      placeholder={town ? `Find a hotel in ${towns.find((t) => t.key === town)?.name ?? place}` : "Find a hotel by name or town"}
      emptyText="No hotel picked yet."
      missingNote="not on Admin → Hotels"
      add={{ href: `${ADMIN_PATHS.hotels}new/`, label: "Add a hotel to the list" }}
      hint="Filter by town, stars and type, then type a few letters or open the list. Hotels show in the order picked, which is the order on the page. Not in the list? Add it, then reload this page."
    />
  );
}
