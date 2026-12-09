"use client";

/**
 * The tours of a tour-card block, in order: search by name to add one, drag a row (or
 * use its arrows) to move it, × to remove it. Each card on the website shows the tour's
 * own photo, title, duration and price; draft tours are marked and stay hidden on the
 * website until published.
 */
import { useId, useMemo, useRef, useState } from "react";
import { fieldId, getAt, IconButton, pathKey, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { inputClass, labelClass } from "@/features/admin-shell/components/ui";
import { ChevronDownIcon, CrossIcon, SearchIcon } from "@/ui/icons";

type Option = { value: string; label: string };

const MAX = 24;

export function TourPicker({ path, tours, label = "Tours" }: { path: Path; tours: readonly Option[]; label?: string }) {
  const { data, set, errors, disabled } = useEditor();
  const slugs = (getAt(data, path) as string[] | undefined) ?? [];
  const [query, setQuery] = useState("");
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const headingId = useId();
  const listId = useId();
  const key = pathKey(path);
  const listError = errors[key];

  const labelOf = (slug: string) => tours.find((t) => t.value === slug)?.label ?? slug;
  const chosen = new Set(slugs);
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return tours.filter((t) => !chosen.has(t.value) && (t.label.toLowerCase().includes(q) || t.value.includes(q))).slice(0, 8);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `chosen` is derived from `slugs`.
  }, [query, tours, slugs]);

  // Each change works on the latest list, so quick clicks in a row all count.
  const update = (change: (list: string[]) => string[]) => set(path, (current: string[] | undefined) => change(current ?? []));
  const move = (from: number, to: number) =>
    update((list) => {
      if (to < 0 || to >= list.length || from === to) return list;
      const next = [...list];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item!);
      return next;
    });
  const add = (slug: string) => {
    update((list) => (list.includes(slug) || list.length >= MAX ? list : [...list, slug]));
    setQuery("");
    searchRef.current?.focus();
  };

  return (
    <div role="group" aria-labelledby={headingId} className="flex min-w-0 flex-col gap-3 sm:col-span-2">
      <div>
        <p id={headingId} className={labelClass}>
          {label} <span className="font-normal text-moss">({slugs.length})</span>
        </p>
        <p className="text-[0.82rem] text-moss">Each card shows the tour&apos;s own photo, title, duration and price. Drag a tour to move it. Drafts show once published.</p>
        {listError ? (
          <p id={fieldId(path)} tabIndex={-1} className="mt-1 text-[0.85rem] text-alert">
            {listError}
          </p>
        ) : null}
      </div>

      {slugs.length ? (
        <ol className="flex flex-col gap-1.5">
          {slugs.map((slug, i) => {
            const error = errors[`${key}.${i}`];
            const draft = labelOf(slug).endsWith("(draft)");
            return (
              <li
                key={`${slug}-${i}`}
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
                  setDragFrom(null);
                  setDragOver(null);
                }}
                onDragEnd={() => {
                  setDragFrom(null);
                  setDragOver(null);
                }}
                className={`flex items-center gap-2 rounded-xl border bg-white px-3 py-2 ${
                  dragOver === i && dragFrom !== i ? "border-river" : error ? "border-alert/50" : "border-ink/12"
                } ${dragFrom === i ? "opacity-50" : ""} ${disabled ? "" : "cursor-grab active:cursor-grabbing"}`}
              >
                <span aria-hidden="true" className="select-none text-moss">
                  ⋮⋮
                </span>
                <span className="w-6 shrink-0 font-mono text-[0.75rem] text-moss tabular-nums">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className={`block truncate ${draft ? "text-moss" : ""}`}>{labelOf(slug)}</span>
                  {error ? <span className="block text-[0.8rem] text-alert">{error}</span> : null}
                </span>
                {!disabled ? (
                  <span className="flex shrink-0 items-center gap-0.5">
                    <IconButton label={`Move “${labelOf(slug)}” up`} disabled={i === 0} onClick={() => move(i, i - 1)}>
                      <ChevronDownIcon className="rotate-180" />
                    </IconButton>
                    <IconButton label={`Move “${labelOf(slug)}” down`} disabled={i === slugs.length - 1} onClick={() => move(i, i + 1)}>
                      <ChevronDownIcon />
                    </IconButton>
                    <IconButton label={`Remove “${labelOf(slug)}”`} danger onClick={() => update((list) => list.filter((_, j) => j !== i))}>
                      <CrossIcon />
                    </IconButton>
                  </span>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="rounded-xl border border-dashed border-ink/15 px-4 py-3 text-[0.9rem] text-moss">No tours yet. Search below to add one.</p>
      )}

      {!disabled ? (
        slugs.length < MAX ? (
          <div className="relative">
            <label htmlFor={`${fieldId(path)}-search`} className="sr-only">
              Add a tour
            </label>
            <SearchIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-moss" />
            <input
              id={`${fieldId(path)}-search`}
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && matches[0]) {
                  e.preventDefault();
                  add(matches[0].value);
                }
                if (e.key === "Escape") setQuery("");
              }}
              placeholder="Add a tour: type its name"
              role="combobox"
              aria-expanded={matches.length > 0}
              aria-controls={listId}
              autoComplete="off"
              className={`${inputClass(false)} pl-9`}
            />
            {query.trim() ? (
              <ul id={listId} role="listbox" className="absolute inset-x-0 top-full z-10 mt-1 max-h-72 overflow-y-auto rounded-xl border border-ink/12 bg-white p-1 shadow-lg">
                {matches.length ? (
                  matches.map((t) => (
                    <li key={t.value} role="option" aria-selected={false}>
                      <button type="button" onClick={() => add(t.value)} className="w-full rounded-lg px-3 py-2 text-left text-[0.92rem] hover:bg-fog">
                        {t.label}
                        <span className="block font-mono text-[0.75rem] text-moss">/tours/{t.value}/</span>
                      </button>
                    </li>
                  ))
                ) : (
                  <li className="px-3 py-2 text-[0.9rem] text-moss">No tour matches “{query.trim()}”, or it&apos;s already in the list.</li>
                )}
              </ul>
            ) : null}
          </div>
        ) : (
          <p className="text-[0.85rem] text-moss">At most {MAX} tours in one group.</p>
        )
      ) : null}
    </div>
  );
}
