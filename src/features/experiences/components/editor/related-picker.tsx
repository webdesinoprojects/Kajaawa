"use client";

/**
 * "You might also like", picked by search (client decisions, 18 Dec 2026): the admin types a few
 * letters to find any tour (tours and experiences) and adds it. Filters narrow the search: Type,
 * Length, Destination and Theme; Length starts on the edited tour's own length, so a day trip
 * starts out offering other day trips. Nothing is added by itself: the row shows exactly the
 * picked ones, in the order of the list (up/down, remove). Stores their slugs at `path`.
 */
import { useRef, useState } from "react";
import { fieldId, getAt, pathKey, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { inputClass, labelClass } from "@/features/admin-shell/components/ui";
import { ChevronDownIcon, CrossIcon } from "@/ui/icons";
import type { RelatedChoice } from "../../related-choice.types";

const norm = (s: string) => s.trim().toLowerCase();
const wordsOf = (s: string) => norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Every typed word must start a word of the title or the address. */
function matches(c: RelatedChoice, typed: string): boolean {
  const words = [...wordsOf(c.title), ...wordsOf(c.slug)];
  return wordsOf(typed).every((t) => words.some((w) => w.startsWith(t)));
}

const TYPES = ["All", "Tours", "Experiences"] as const;
const LENGTHS = [
  { id: "all", label: "Any length" },
  { id: "day", label: "A day or less" },
  { id: "short", label: "2–3 days" },
  { id: "long", label: "4 days or more" },
] as const;
type LengthId = (typeof LENGTHS)[number]["id"];

export function RelatedPicker({
  path,
  label,
  hint,
  choices,
  destinations,
  themes,
  ownLength,
}: {
  path: Path;
  label: string;
  hint?: string;
  choices: readonly RelatedChoice[];
  /** Every destination, for the Destination filter. */
  destinations: readonly { value: string; label: string }[];
  /** Every theme (tour and experience lists), for the Theme filter. */
  themes: readonly { value: string; label: string }[];
  /** The edited tour's length group: where the Length filter starts. */
  ownLength: "day" | "short" | "long" | null;
}) {
  const { data, set, errors, disabled } = useEditor();
  const picked = (getAt(data, path) as string[] | undefined) ?? [];
  const [text, setText] = useState("");
  const [filter, setFilter] = useState<(typeof TYPES)[number]>("All");
  const [length, setLength] = useState<LengthId>(ownLength ?? "all");
  const [destination, setDestination] = useState("");
  const [theme, setTheme] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const blurTimer = useRef<number | undefined>(undefined);
  const id = fieldId(path);
  const listId = `${id}-list`;
  const error = errors[pathKey(path)] ?? Object.entries(errors).find(([k]) => k.startsWith(`${pathKey(path)}.`))?.[1];

  const bySlug = new Map(choices.map((c) => [c.slug, c]));
  const options = choices
    .filter((c) => !picked.includes(c.slug))
    .filter((c) => filter === "All" || (filter === "Tours" ? c.kind === "Tour" : c.kind === "Experience"))
    .filter((c) => length === "all" || c.length === length)
    .filter((c) => !destination || c.destinations.includes(destination))
    .filter((c) => !theme || c.themes.includes(theme))
    .filter((c) => matches(c, text))
    .slice(0, 50);
  const show = open && !disabled;

  const add = (c: RelatedChoice) => {
    set(path, [...picked, c.slug]);
    setText("");
    setActive(0);
  };
  const remove = (slug: string) => set(path, picked.filter((s) => s !== slug));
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
          {picked.map((slug, i) => {
            const c = bySlug.get(slug);
            return (
              <li key={slug} className={`flex items-center gap-3 rounded-xl border px-3 py-2 ${c ? "border-ink/10 bg-fog" : "border-alert/40 bg-alert/5"}`}>
                <span className="font-mono text-[0.8rem] text-moss tabular-nums">{i + 1}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[0.92rem] font-medium">{c ? c.title : slug}</span>
                  <span className="text-[0.78rem] text-moss">
                    {c ? (
                      <>
                        {c.kind}
                        {c.draft ? <span className="text-alert"> · draft, not shown on the website</span> : null}
                      </>
                    ) : (
                      <span className="text-alert">Not found any more, so the website skips it. Remove it.</span>
                    )}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1 text-moss">
                  <button type="button" aria-label={`Move up: ${c?.title ?? slug}`} disabled={disabled || i === 0} onClick={() => move(i, -1)} className="grid size-8 place-items-center rounded-full hover:bg-ink/8 hover:text-ink disabled:opacity-30">
                    <ChevronDownIcon className="rotate-180" />
                  </button>
                  <button type="button" aria-label={`Move down: ${c?.title ?? slug}`} disabled={disabled || i === picked.length - 1} onClick={() => move(i, 1)} className="grid size-8 place-items-center rounded-full hover:bg-ink/8 hover:text-ink disabled:opacity-30">
                    <ChevronDownIcon />
                  </button>
                  <button type="button" aria-label={`Remove: ${c?.title ?? slug}`} disabled={disabled} onClick={() => remove(slug)} className="grid size-8 place-items-center rounded-full hover:bg-ink/8 hover:text-ink disabled:opacity-30">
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
        <ChipRow label="Type" options={TYPES.map((t) => ({ id: t, label: t }))} value={filter} disabled={disabled} onChange={(v) => { setFilter(v as typeof filter); setActive(0); }} />
        <ChipRow label="Length" options={[...LENGTHS]} value={length} disabled={disabled} onChange={(v) => { setLength(v as LengthId); setActive(0); }} />
        <div className="flex flex-wrap gap-3">
          <FilterSelect label="Destination" value={destination} options={destinations} anyLabel="Any destination" disabled={disabled} onChange={(v) => { setDestination(v); setActive(0); }} />
          <FilterSelect label="Theme" value={theme} options={themes} anyLabel="Any theme" disabled={disabled} onChange={(v) => { setTheme(v); setActive(0); }} />
        </div>
      </div>
      <div className="relative w-full max-w-xl">
        <input
          id={`${id}-search`}
          value={text}
          disabled={disabled}
          placeholder="Find a tour or experience to add, e.g. Dawki"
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
            aria-label="Tours and experiences"
            className="absolute inset-x-0 top-full z-40 mt-1.5 max-h-80 overflow-y-auto rounded-xl border border-ink/10 bg-white p-1.5 shadow-[0_24px_60px_-20px_rgb(8_44_41/0.45)]"
          >
            {options.length ? (
              options.map((c, i) => (
                <li
                  key={c.slug}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => add(c)}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-[0.92rem] ${i === active ? "bg-fog" : ""}`}
                >
                  <span className="truncate">
                    {c.title}
                    {c.draft ? <span className="text-moss"> (draft)</span> : null}
                  </span>
                  <span className="shrink-0 rounded-full bg-ink/8 px-2 py-0.5 text-[0.75rem] font-medium text-moss">{c.kind}</span>
                </li>
              ))
            ) : (
              <li className="px-3 py-2 text-[0.88rem] text-moss">{text.trim() ? `Nothing matches “${text.trim()}” with these filters.` : "Nothing left with these filters. Try “Any length” or another filter."}</li>
            )}
          </ul>
        ) : null}
      </div>
      {hint ? <p className="text-[0.85rem] text-moss">{hint}</p> : null}
      {error ? <p className="text-[0.85rem] text-alert">{error}</p> : null}
    </div>
  );
}

/** One filter as a row of chips. */
function ChipRow({ label, options, value, disabled, onChange }: { label: string; options: readonly { id: string; label: string }[]; value: string; disabled: boolean; onChange: (id: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
      <span className="w-20 shrink-0 text-[0.82rem] text-moss">{label}</span>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          disabled={disabled}
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={`rounded-full border px-3 py-1 text-[0.82rem] font-medium transition-colors disabled:cursor-not-allowed ${
            value === o.id ? "border-ink bg-ink text-fog" : "border-ink/15 bg-white text-moss hover:border-ink/40 hover:text-ink"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** One filter as a drop-down, "Any …" first. */
function FilterSelect({ label, value, options, anyLabel, disabled, onChange }: { label: string; value: string; options: readonly { value: string; label: string }[]; anyLabel: string; disabled: boolean; onChange: (value: string) => void }) {
  return (
    <label className="flex items-center gap-2 text-[0.82rem] text-moss">
      <span className="w-20 shrink-0">{label}</span>
      <select value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={`${inputClass(false)} h-9 w-auto min-w-44 px-2 text-[0.88rem]`}>
        <option value="">{anyLabel}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
