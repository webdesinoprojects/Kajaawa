"use client";

/**
 * One Attractions page row, picked by search (client decisions, 21 Dec 2026): the admin types a few
 * letters to find a published tour, experience or attraction and adds it. Filters narrow the
 * search: Type (All · Tours · Experiences · Attractions) and Destination, which starts on the
 * edited destination. The row shows exactly the picked ones, in the order of the list (up/down,
 * remove). Stores "tour:<address>" / "attraction:<address>" at `path`.
 */
import { useRef, useState } from "react";
import { fieldId, getAt, pathKey, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { inputClass, labelClass } from "@/features/admin-shell/components/ui";
import { ChevronDownIcon, CrossIcon } from "@/ui/icons";
import type { RowChoice } from "../../row-choice.types";

const norm = (s: string) => s.trim().toLowerCase();
const wordsOf = (s: string) => norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Every typed word must start a word of the title or the address. */
function matches(c: RowChoice, typed: string): boolean {
  const words = [...wordsOf(c.title), ...wordsOf(c.key.split(":")[1] ?? "")];
  return wordsOf(typed).every((t) => words.some((w) => w.startsWith(t)));
}

const TYPES = [
  { id: "all", label: "All" },
  { id: "tours", label: "Tours" },
  { id: "experiences", label: "Experiences" },
  { id: "attractions", label: "Attractions" },
] as const;
type TypeId = (typeof TYPES)[number]["id"];

const ofType = (c: RowChoice, type: TypeId) =>
  type === "all" ||
  (type === "tours" && (c.kind === "Tour" || c.kind === "Tour & Experience")) ||
  (type === "experiences" && (c.kind === "Experience" || c.kind === "Tour & Experience")) ||
  (type === "attractions" && c.kind === "Attraction");

export function RowCardsPicker({
  path,
  label,
  choices,
  destinations,
  destination,
}: {
  path: Path;
  label: string;
  choices: readonly RowChoice[];
  /** Every destination, for the Destination filter. */
  destinations: readonly { value: string; label: string }[];
  /** The edited destination's address: where the Destination filter starts. */
  destination: string;
}) {
  const { data, set, errors, disabled } = useEditor();
  const picked = (getAt(data, path) as string[] | undefined) ?? [];
  const [text, setText] = useState("");
  const [type, setType] = useState<TypeId>("all");
  const [place, setPlace] = useState(destinations.some((d) => d.value === destination) ? destination : "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const blurTimer = useRef<number | undefined>(undefined);
  const id = fieldId(path);
  const listId = `${id}-list`;
  const error = errors[pathKey(path)] ?? Object.entries(errors).find(([k]) => k.startsWith(`${pathKey(path)}.`))?.[1];

  const byKey = new Map(choices.map((c) => [c.key, c]));
  const options = choices
    .filter((c) => !picked.includes(c.key))
    .filter((c) => ofType(c, type))
    .filter((c) => !place || c.destinations.includes(place))
    .filter((c) => matches(c, text))
    .slice(0, 50);
  const show = open && !disabled;

  const add = (c: RowChoice) => {
    set(path, [...picked, c.key]);
    setText("");
    setActive(0);
  };
  const remove = (key: string) => set(path, picked.filter((k) => k !== key));
  const move = (i: number, by: -1 | 1) => {
    const next = [...picked];
    [next[i], next[i + by]] = [next[i + by]!, next[i]!];
    set(path, next);
  };

  return (
    <div id={id} tabIndex={-1} className="flex min-w-0 flex-col gap-2 sm:col-span-2">
      <label htmlFor={`${id}-search`} className={labelClass}>
        {label}
      </label>

      {picked.length ? (
        <ol className="flex flex-col gap-1.5">
          {picked.map((key, i) => {
            const c = byKey.get(key);
            return (
              <li key={key} className={`flex items-center gap-3 rounded-xl border px-3 py-2 ${c ? "border-ink/10 bg-fog" : "border-alert/40 bg-alert/5"}`}>
                <span className="font-mono text-[0.8rem] text-moss tabular-nums">{i + 1}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[0.92rem] font-medium">{c ? c.title : key}</span>
                  <span className="text-[0.78rem] text-moss">
                    {c ? c.kind : <span className="text-alert">Not published (or deleted), so the website skips it. Remove it.</span>}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1 text-moss">
                  <button type="button" aria-label={`Move up: ${c?.title ?? key}`} disabled={disabled || i === 0} onClick={() => move(i, -1)} className="grid size-8 place-items-center rounded-full hover:bg-ink/8 hover:text-ink disabled:opacity-30">
                    <ChevronDownIcon className="rotate-180" />
                  </button>
                  <button type="button" aria-label={`Move down: ${c?.title ?? key}`} disabled={disabled || i === picked.length - 1} onClick={() => move(i, 1)} className="grid size-8 place-items-center rounded-full hover:bg-ink/8 hover:text-ink disabled:opacity-30">
                    <ChevronDownIcon />
                  </button>
                  <button type="button" aria-label={`Remove: ${c?.title ?? key}`} disabled={disabled} onClick={() => remove(key)} className="grid size-8 place-items-center rounded-full hover:bg-ink/8 hover:text-ink disabled:opacity-30">
                    <CrossIcon />
                  </button>
                </span>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="text-[0.88rem] text-moss">None picked yet, so the website hides this row.</p>
      )}

      <div className="mt-1 flex flex-col gap-2 rounded-xl border border-ink/10 bg-fog/50 p-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Type">
          <span className="w-20 shrink-0 text-[0.82rem] text-moss">Type</span>
          {TYPES.map((o) => (
            <button
              key={o.id}
              type="button"
              disabled={disabled}
              aria-pressed={type === o.id}
              onClick={() => {
                setType(o.id);
                setActive(0);
              }}
              className={`rounded-full border px-3 py-1 text-[0.82rem] font-medium transition-colors disabled:cursor-not-allowed ${
                type === o.id ? "border-ink bg-ink text-fog" : "border-ink/15 bg-white text-moss hover:border-ink/40 hover:text-ink"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-[0.82rem] text-moss">
          <span className="w-20 shrink-0">Destination</span>
          <select
            value={place}
            disabled={disabled}
            onChange={(e) => {
              setPlace(e.target.value);
              setActive(0);
            }}
            className={`${inputClass(false)} h-9 w-auto min-w-44 px-2 text-[0.88rem]`}
          >
            <option value="">Any destination</option>
            {destinations.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="relative w-full max-w-xl">
        <input
          id={`${id}-search`}
          value={text}
          disabled={disabled}
          placeholder="Find a tour, experience or attraction to add, e.g. Dawki"
          autoComplete="off"
          role="combobox"
          aria-expanded={show}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={show && options[active] ? `${listId}-${active}` : undefined}
          aria-invalid={Boolean(error)}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
            setActive(0);
          }}
          onFocus={() => {
            window.clearTimeout(blurTimer.current);
            setOpen(true);
          }}
          onClick={() => setOpen(true)}
          onBlur={() => {
            blurTimer.current = window.setTimeout(() => setOpen(false), 120);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              if (options.length) setActive((a) => (a + 1) % options.length);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              if (options.length) setActive((a) => (a <= 0 ? options.length - 1 : a - 1));
            } else if (e.key === "Enter") {
              // Never submits the form: Enter only adds.
              e.preventDefault();
              if (show && options[active]) add(options[active]);
            } else if (e.key === "Escape") {
              e.preventDefault();
              setOpen(false);
            }
          }}
          className={`${inputClass(Boolean(error))} h-10 px-3`}
        />
        {show ? (
          <ul
            id={listId}
            role="listbox"
            aria-label="Tours, experiences and attractions"
            className="absolute inset-x-0 top-full z-40 mt-1.5 max-h-80 overflow-y-auto rounded-xl border border-ink/10 bg-white p-1.5 shadow-[0_24px_60px_-20px_rgb(8_44_41/0.45)]"
          >
            {options.length ? (
              options.map((c, i) => (
                <li
                  key={c.key}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => add(c)}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-[0.92rem] ${i === active ? "bg-fog" : ""}`}
                >
                  <span className="truncate">{c.title}</span>
                  <span className="shrink-0 rounded-full bg-ink/8 px-2 py-0.5 text-[0.75rem] font-medium text-moss">{c.kind}</span>
                </li>
              ))
            ) : (
              <li className="px-3 py-2 text-[0.88rem] text-moss">{text.trim() ? `Nothing matches “${text.trim()}” with these filters.` : "Nothing left with these filters. Try “All” or “Any destination”."}</li>
            )}
          </ul>
        ) : null}
      </div>
      {error ? <p className="text-[0.85rem] text-alert">{error}</p> : null}
    </div>
  );
}
