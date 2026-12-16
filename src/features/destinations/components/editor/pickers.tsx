"use client";

/**
 * The destination's places: a setting, never shown on the website. They decide which cabs
 * belong to the destination (a cab trip that starts or ends at one of them). Tours and
 * experiences don't use them: each one ticks its destinations in its own editor (14 Dec 2026).
 */
import { useState } from "react";
import { getAt, pathKey, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { inputClass, labelClass, secondaryButton } from "@/features/admin-shell/components/ui";
import { CrossIcon, PlusIcon } from "@/ui/icons";

/**
 * The destination's places: names typed freely, plus one-click chips for the places
 * the cab price list knows (so the Cabs page matches them exactly).
 */
export function PlacesField({ path, priceListPlaces }: { path: Path; priceListPlaces: readonly string[] }) {
  const { data, set, errors, disabled } = useEditor();
  const places = (getAt(data, path) as string[] | undefined) ?? [];
  const [draft, setDraft] = useState("");
  const has = (name: string) => places.some((p) => p.trim().toLowerCase() === name.trim().toLowerCase());
  const add = (name: string) => {
    const clean = name.trim();
    if (clean && !has(clean)) set(path, [...places, clean]);
  };
  const error = errors[pathKey(path)] ?? Object.entries(errors).find(([k]) => k.startsWith(`${pathKey(path)}.`))?.[1];
  const fromPriceList = priceListPlaces.filter((p) => !has(p));

  return (
    <div className="flex flex-col gap-3 sm:col-span-2">
      <p className={labelClass}>
        This destination’s places <span className="font-normal text-moss">({places.length})</span>
      </p>
      {places.length ? (
        <ul className="flex flex-wrap gap-2">
          {places.map((p) => (
            <li key={p} className="flex items-center gap-1 rounded-full border border-river bg-river/8 py-1 pr-1 pl-3 text-[0.88rem]">
              {p}
              {priceListPlaces.includes(p) ? <span className="text-[0.75rem] text-moss">· cabs</span> : null}
              {!disabled ? (
                <button type="button" aria-label={`Remove ${p}`} onClick={() => set(path, places.filter((x) => x !== p))} className="grid size-6 place-items-center rounded-full text-moss hover:bg-ink/8 hover:text-alert">
                  <CrossIcon />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[0.88rem] text-moss">No places yet: no cab cards show for this destination, and its Cabs page lists every route, airport transfer, package and hourly rental.</p>
      )}
      {!disabled ? (
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add(draft);
                setDraft("");
              }
            }}
            placeholder="e.g. Nongriat"
            aria-label="Add a place"
            className={`${inputClass(false)} h-10 max-w-xs`}
          />
          <button
            type="button"
            onClick={() => {
              add(draft);
              setDraft("");
            }}
            className={`${secondaryButton} h-10 px-4 text-[0.9rem]`}
          >
            <PlusIcon /> Add place
          </button>
        </div>
      ) : null}
      {!disabled && fromPriceList.length ? (
        <div className="flex flex-wrap items-center gap-2 text-[0.85rem]">
          <span className="text-moss">From the cab price list:</span>
          {fromPriceList.map((p) => (
            <button key={p} type="button" onClick={() => add(p)} className="rounded-full border border-ink/15 px-3 py-1 text-moss hover:border-ink/30 hover:text-ink">
              + {p}
            </button>
          ))}
        </div>
      ) : null}
      {error ? <p className="text-[0.85rem] text-alert">{error}</p> : null}
    </div>
  );
}
