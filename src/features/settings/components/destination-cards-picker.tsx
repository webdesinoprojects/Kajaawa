"use client";

/**
 * Picks destinations as photo cards (client request, 29 Dec 2026: the home page's "Top
 * destinations"): the chosen ones in order, dragged or moved with their arrows, then a search
 * over the rest, also as cards. Only destinations. Stores their addresses ("meghalaya").
 */
import { useState } from "react";
import { fieldId, getAt, IconButton, pathKey, PhotoThumb, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { inputClass, labelClass } from "@/features/admin-shell/components/ui";
import { ArrowLeftIcon, ArrowRightIcon, CrossIcon, PlusIcon } from "@/ui/icons";
import type { DestinationChoice } from "../settings-admin.types";

const GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4";

function Photo({ src }: { src: string | null }) {
  return <span className="relative block aspect-[4/3] overflow-clip bg-river">{src ? <PhotoThumb key={src} src={src} /> : null}</span>;
}

export function DestinationCardsPicker({ path, destinations, max }: { path: Path; destinations: readonly DestinationChoice[]; max: number }) {
  const { data, set, errors, disabled } = useEditor();
  const picks = (getAt(data, path) as string[] | undefined) ?? [];
  const [query, setQuery] = useState("");
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const id = fieldId(path);
  const key = pathKey(path);
  const error = errors[key] ?? Object.entries(errors).find(([k]) => k.startsWith(`${key}.`))?.[1];

  const update = (change: (list: string[]) => string[]) => set(path, (current: string[] | undefined) => change(current ?? []));
  const move = (from: number, to: number) =>
    update((list) => {
      if (to < 0 || to >= list.length || from === to) return list;
      const next = [...list];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item!);
      return next;
    });

  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const rest = destinations.filter((d) => !picks.includes(d.slug) && words.every((w) => `${d.name} ${d.slug}`.toLowerCase().includes(w)));
  const full = picks.length >= max;

  return (
    <div role="group" aria-labelledby={`${id}-label`} className="flex min-w-0 flex-col gap-4 sm:col-span-2">
      <div>
        <p id={`${id}-label`} className={labelClass}>
          Destinations on the home page <span className="font-normal text-moss">({picks.length})</span>
        </p>
        <p className="text-[0.82rem] text-moss">Shown in this order. Drag a card, or use its arrows, to move it. With none, the section is hidden.</p>
        {error ? (
          <p id={id} tabIndex={-1} className="mt-1 text-[0.85rem] text-alert">
            {error}
          </p>
        ) : null}
      </div>

      {picks.length ? (
        <ol className={GRID}>
          {picks.map((slug, i) => {
            const d = destinations.find((x) => x.slug === slug);
            const name = d?.name ?? slug;
            return (
              <li
                key={slug}
                draggable={!disabled}
                onDragStart={(e) => {
                  setDragFrom(i);
                  e.dataTransfer.effectAllowed = "move";
                }}
                onDragOver={(e) => {
                  if (dragFrom === null) return;
                  e.preventDefault();
                  setDragOver(i);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragFrom !== null) move(dragFrom, i);
                }}
                onDragEnd={() => {
                  setDragFrom(null);
                  setDragOver(null);
                }}
                className={`overflow-clip rounded-xl border bg-white ${dragFrom !== null && dragOver === i && dragFrom !== i ? "border-river" : "border-ink/12"} ${dragFrom === i ? "opacity-50" : ""} ${disabled ? "" : "cursor-grab active:cursor-grabbing"}`}
              >
                <Photo src={d?.image ?? null} />
                <div className="flex flex-col gap-1 p-2.5">
                  <p className="truncate text-[0.92rem] font-medium">
                    <span className="mr-1.5 font-mono text-[0.75rem] text-moss">{i + 1}</span>
                    {name}
                  </p>
                  {!d ? <p className="text-[0.78rem] text-alert">Not on the site any more. Remove it.</p> : d.draft ? <p className="text-[0.78rem] text-moss">Draft: shows once published.</p> : null}
                  {!disabled ? (
                    <div className="flex items-center">
                      <IconButton label={`Move “${name}” earlier`} disabled={i === 0} onClick={() => move(i, i - 1)}>
                        <ArrowLeftIcon />
                      </IconButton>
                      <IconButton label={`Move “${name}” later`} disabled={i === picks.length - 1} onClick={() => move(i, i + 1)}>
                        <ArrowRightIcon />
                      </IconButton>
                      <span className="ml-auto">
                        <IconButton label={`Remove “${name}”`} danger onClick={() => update((list) => list.filter((s) => s !== slug))}>
                          <CrossIcon />
                        </IconButton>
                      </span>
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      ) : null}

      {!disabled ? (
        <div className="flex flex-col gap-3 rounded-xl border border-ink/10 bg-fog/40 p-4">
          <label htmlFor={`${id}-search`} className={labelClass}>
            Add a destination
          </label>
          <input
            id={`${id}-search`}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            // Enter adds the first card, never sends the form.
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              if (words.length && rest[0] && !full) update((list) => [...list, rest[0]!.slug]);
            }}
            placeholder="Search destinations, e.g. “me” for Meghalaya"
            className={inputClass(false)}
          />
          {full ? (
            <p className="text-[0.85rem] text-moss">That&apos;s the most: {max}. Remove one to add another.</p>
          ) : rest.length ? (
            <ul className={`${GRID} max-h-[26rem] overflow-y-auto`}>
              {rest.map((d) => (
                <li key={d.slug}>
                  <button type="button" onClick={() => update((list) => (list.includes(d.slug) ? list : [...list, d.slug]))} className="group block w-full cursor-pointer overflow-clip rounded-xl border border-ink/12 bg-white text-left transition-colors hover:border-river">
                    <Photo src={d.image} />
                    <span className="flex items-center justify-between gap-2 p-2.5">
                      <span className="min-w-0">
                        <span className="block truncate text-[0.92rem] font-medium">{d.name}</span>
                        {d.draft ? <span className="block text-[0.78rem] text-moss">Draft</span> : null}
                      </span>
                      <PlusIcon className="shrink-0 text-river" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[0.85rem] text-moss">{words.length ? "No destination found with these words." : "Every destination is already added."}</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
