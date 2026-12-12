"use client";

/**
 * The destination form's pickers: tours and things to do are picked from the Tours
 * and Experiences sections instead of being typed again, and the destination's places
 * (which drive the "Suggested" lists and the Cabs page) are one list.
 *
 * A picked item keeps only what belongs to this destination (Popular, its themes);
 * what its card shows is read from the tour or experience when the page is built.
 */
import { useState } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { getAt, List, pathKey, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { inputClass, labelClass, secondaryButton } from "@/features/admin-shell/components/ui";
import { ArrowUpRightIcon, CrossIcon, PlusIcon } from "@/ui/icons";
import { mentionsPlace } from "../../destination-picks";
import type { PickOption } from "../../destinations-admin.types";

/** One thing that can be picked: a tour or an experience. */
export type Pickable = PickOption & { kind: "tour" | "experience" };

/** The key a picked item is known by in the list ("tour:<slug>"). */
export const pickKey = (p: { kind: "tour" | "experience"; slug: string }) => `${p.kind}:${p.slug}`;

/** The admin edit page of a tour or experience. */
export const editHref = (p: Pickable) => `${p.kind === "tour" ? ADMIN_PATHS.tours : ADMIN_PATHS.experiences}${p.id}/`;

/** A short note after an item's name: draft, no duration. */
export function pickFlags(p: Pickable | undefined): string {
  if (!p) return " (not found)";
  return [p.draft ? "draft" : "", p.days === null ? "no duration" : ""].filter(Boolean).map((f) => ` · ${f}`).join("");
}

/**
 * Picked items (a List the client reorders and removes from) and, under it, a panel
 * to add more: a search box, "Only suggested", tick boxes and "Add all suggested".
 */
export function PickList<T extends { slug: string }>({
  path,
  label,
  noun,
  options,
  places,
  kindOf,
  make,
  children,
}: {
  path: Path;
  label: string;
  /** "tour" / "thing to do", for buttons and hints. */
  noun: { one: string; many: string };
  options: readonly Pickable[];
  /** The destination's name and places: what makes an option "suggested". */
  places: readonly string[];
  /** Which kind a stored item is (tours are always "tour"). */
  kindOf: (item: T) => "tour" | "experience";
  make: (option: Pickable) => T;
  /** The item's own fields (Popular, themes), under its name. */
  children: (itemPath: Path, item: T, option: Pickable | undefined) => React.ReactNode;
}) {
  const { data, set, disabled } = useEditor();
  const items = (getAt(data, path) as T[] | undefined) ?? [];
  const byKey = new Map(options.map((o) => [pickKey(o), o]));
  const optionOf = (item: T) => byKey.get(pickKey({ kind: kindOf(item), slug: item.slug }));
  const picked = new Set(items.map((i) => pickKey({ kind: kindOf(i), slug: i.slug })));

  return (
    <>
      <List<T>
        path={path}
        label={label}
        noAdd
        make={() => items[0]!}
        openNew={false}
        title={(item) => {
          const o = optionOf(item);
          return `${o?.title ?? item.slug}${o && o.kind === "experience" && options.some((x) => x.kind === "tour") ? " · experience" : ""}${pickFlags(o)}`;
        }}
      >
        {(p, item) => {
          const o = optionOf(item);
          return (
            <>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.88rem] text-moss sm:col-span-2">
                <span>{o?.duration || "No duration"}</span>
                {o ? (
                  <a href={editHref(o)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-river underline underline-offset-4">
                    Edit {o.kind} <ArrowUpRightIcon />
                  </a>
                ) : null}
              </div>
              {!o ? <p className="text-[0.85rem] text-alert sm:col-span-2">This {noun.one} no longer exists. Remove it from the list.</p> : null}
              {o?.draft ? <p className="text-[0.85rem] text-moss sm:col-span-2">It’s a draft, so the website leaves it out until it’s published.</p> : null}
              {o && o.days === null ? (
                <p className="text-[0.85rem] text-alert sm:col-span-2">
                  No duration: it shows only without a length filter.{" "}
                  <a href={editHref(o)} target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-4">
                    Add it in {o.kind === "tour" ? "Tours" : "Experiences"} ↗
                  </a>
                </p>
              ) : null}
              {children(p, item, o)}
            </>
          );
        }}
      </List>
      {!disabled ? <AddPanel noun={noun} options={options.filter((o) => !picked.has(pickKey(o)))} places={places} onAdd={(list) => set(path, (cur: unknown) => [...((cur as T[] | undefined) ?? []), ...list.map(make)])} /> : null}
    </>
  );
}

function AddPanel({ noun, options, places, onAdd }: { noun: { one: string; many: string }; options: readonly Pickable[]; places: readonly string[]; onAdd: (list: Pickable[]) => void }) {
  const [query, setQuery] = useState("");
  const [onlySuggested, setOnlySuggested] = useState(true);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const suggested = options.filter((o) => mentionsPlace([o.title, o.slug.replace(/-/g, " ")], places));
  const q = query.trim().toLowerCase();
  const shown = (onlySuggested ? suggested : options).filter((o) => !q || o.title.toLowerCase().includes(q) || o.slug.includes(q));
  const add = (list: Pickable[]) => {
    onAdd(list);
    setTicked(new Set());
  };

  return (
    <details className="rounded-xl border border-dashed border-ink/20 bg-fog/30 sm:col-span-2">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 font-medium select-none [&::-webkit-details-marker]:hidden">
        <PlusIcon /> Add {noun.many}
        <span className="font-normal text-moss">
          ({suggested.length} suggested, {options.length} not added yet)
        </span>
      </summary>
      <div className="flex flex-col gap-3 border-t border-ink/10 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${noun.many}…`}
            aria-label={`Search ${noun.many}`}
            className={`${inputClass(false)} h-10 max-w-xs`}
          />
          <label className="flex cursor-pointer items-center gap-2 text-[0.9rem]">
            <input type="checkbox" checked={onlySuggested} onChange={(e) => setOnlySuggested(e.target.checked)} className="size-4 accent-river" />
            Only suggested for this destination
          </label>
        </div>
        <p className="text-[0.82rem] text-moss">
          Suggested: the name mentions this destination or one of its places (Settings tab → This destination’s places).
        </p>
        {shown.length ? (
          <ul className="flex max-h-80 flex-col overflow-y-auto rounded-lg border border-ink/10 bg-white">
            {shown.map((o) => {
              const key = pickKey(o);
              return (
                <li key={key} className="border-b border-ink/6 last:border-0">
                  <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-fog/50">
                    <input
                      type="checkbox"
                      checked={ticked.has(key)}
                      onChange={(e) =>
                        setTicked((t) => {
                          const next = new Set(t);
                          if (e.target.checked) next.add(key);
                          else next.delete(key);
                          return next;
                        })
                      }
                      className="size-4 accent-river"
                    />
                    <span className="min-w-0 flex-1 truncate">{o.title}</span>
                    {options.some((x) => x.kind !== o.kind) ? <span className="shrink-0 text-[0.78rem] text-moss">{o.kind === "tour" ? "Tour" : "Experience"}</span> : null}
                    <span className="shrink-0 text-[0.78rem] text-moss">
                      {o.duration || "no duration"}
                      {o.draft ? " · draft" : ""}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-[0.88rem] text-moss">{options.length ? "Nothing matches." : `Every ${noun.one} is already added.`}</p>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!ticked.size} onClick={() => add(options.filter((o) => ticked.has(pickKey(o))))} className={`${secondaryButton} h-10 px-4 text-[0.9rem]`}>
            Add ticked ({ticked.size})
          </button>
          <button type="button" disabled={!suggested.length} onClick={() => add(suggested)} className={`${secondaryButton} h-10 px-4 text-[0.9rem]`}>
            Add all suggested ({suggested.length})
          </button>
        </div>
      </div>
    </details>
  );
}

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
        <p className="text-[0.88rem] text-moss">No places yet: the Cabs page shows every cab, and only names that mention the destination itself are suggested.</p>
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
