"use client";

/**
 * Pick records from a list by typing (the hotels of a tour's stop, the attractions of an itinerary
 * day…): type a few letters to find one; picked ones show as chips, in the order picked (the
 * order on the page); a cross removes one. Stores their slugs at `path`. Enter only picks, it
 * never submits the form.
 */
import { useRef, useState, type ReactNode } from "react";
import { fieldId, getAt, pathKey, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { inputClass, labelClass } from "@/features/admin-shell/components/ui";
import { ArrowUpRightIcon, CrossIcon } from "@/ui/icons";
import { ScrollRow } from "@/ui/scroll-row";

/** One record the picker offers. `detail` follows its name ("· Shillong"); drafts are marked in the list. */
export type ChipChoice = { slug: string; name: string; detail: string; draft: boolean };

const norm = (s: string) => s.trim().toLowerCase();

/** Does a word of the name or detail start with what was typed? */
function matches(c: ChipChoice, typed: string): boolean {
  const q = norm(typed);
  if (!q) return true;
  return [c.name, c.detail].some((text) => norm(text).startsWith(q) || norm(text).split(/[\s\-–/.]+/).some((w) => w.startsWith(q)));
}

export function ChipPicker({
  path,
  label,
  noun,
  choices,
  first,
  showDetail = () => true,
  chipNote,
  placeholder,
  emptyText,
  missingNote,
  add,
  hint,
  wide = true,
  oneRow = false,
  searchFilter,
  controls,
}: {
  path: Path;
  /** The field's legend: "Hotels". */
  label: string;
  /** One of them, lower case: "hotel" (for "Find a hotel", "No hotel matches…"). */
  noun: string;
  choices: readonly ChipChoice[];
  /** Which ones come first in the list (e.g. the stop's own place); a line separates them from the rest. */
  first?: (c: ChipChoice) => boolean;
  /** Whether a chip shows its detail (e.g. hide the place when it's the stop's own). */
  showDetail?: (c: ChipChoice) => boolean;
  /** A note after a picked one's name, e.g. "no photos yet" (empty for none). */
  chipNote: (c: ChipChoice) => string;
  placeholder: string;
  /** Shown in place of the chips when none is picked. */
  emptyText: string;
  /** Note on a picked slug that is no longer in the list. */
  missingNote: string;
  /** The link to add a new one to the list. Left out: no link (search only). */
  add?: { href: string; label: string };
  hint: ReactNode;
  wide?: boolean;
  /** Picked ones stay on one row that scrolls sideways, instead of making the form longer. */
  oneRow?: boolean;
  /**
   * Narrows only the search list (e.g. the hotel filters, 18 Dec 2026); picked ones always show
   * as chips, whatever the filters.
   */
  searchFilter?: (c: ChipChoice) => boolean;
  /** Shown above the search box (e.g. the filter dropdowns). */
  controls?: ReactNode;
}) {
  const { data, set, errors, disabled } = useEditor();
  const chosen = (getAt(data, path) as string[] | undefined) ?? [];
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const blurTimer = useRef<number | undefined>(undefined);
  const id = fieldId(path);
  const listId = `${id}-list`;
  const inputId = `${id}-search`;
  const error = errors[pathKey(path)] ?? Object.entries(errors).find(([k]) => k.startsWith(`${pathKey(path)}.`))?.[1];
  const bySlug = new Map(choices.map((c) => [c.slug, c]));

  const found = choices.filter((c) => (!searchFilter || searchFilter(c)) && matches(c, text));
  const top = first ? found.filter(first) : [];
  const rest = found.filter((c) => !top.includes(c));
  const options = [...top, ...rest].slice(0, 60);
  const show = open && !disabled;

  const toggle = (slug: string) => set(path, chosen.includes(slug) ? chosen.filter((s) => s !== slug) : [...chosen, slug]);
  const pick = (slug: string) => {
    toggle(slug);
    setText("");
    setActive(0);
  };

  const chips = chosen.map((slug) => {
    const c = bySlug.get(slug);
    const note = !c ? missingNote : chipNote(c);
    return (
      <li
        key={slug}
        className={`flex items-center gap-1.5 rounded-full border py-1 pr-1.5 pl-3 text-[0.88rem] ${c ? "border-river bg-river/8 text-ink" : "border-alert/40 text-alert"}`}
      >
        <span>
          {c?.name ?? slug}
          {c && c.detail && showDetail(c) ? <span className="text-moss"> · {c.detail}</span> : null}
          {note ? <span className="text-[0.78rem] text-moss"> ({note})</span> : null}
        </span>
        <button
          type="button"
          disabled={disabled}
          onClick={() => toggle(slug)}
          aria-label={`Remove ${c?.name ?? slug}`}
          className="grid size-5 place-items-center rounded-full text-moss transition-colors hover:bg-ink/10 hover:text-ink disabled:cursor-not-allowed"
        >
          <CrossIcon className="text-[0.7rem]" />
        </button>
      </li>
    );
  });
  const chipsLabel = `Picked ${label.toLowerCase()}, in page order`;

  return (
    <fieldset id={id} tabIndex={-1} className={`flex min-w-0 flex-col gap-2 ${wide ? "sm:col-span-2" : ""}`}>
      <legend className={`${labelClass} mb-1`}>{label}</legend>
      {chosen.length ? (
        oneRow ? (
          <ScrollRow label={chipsLabel} count={chosen.length}>
            {chips}
          </ScrollRow>
        ) : (
          <ol className="flex flex-wrap gap-2" aria-label={chipsLabel}>
            {chips}
          </ol>
        )
      ) : (
        <p className="text-[0.85rem] text-moss">{emptyText}</p>
      )}
      {controls}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-md">
          <label htmlFor={inputId} className="sr-only">
            Find a {noun}
          </label>
          <input
            id={inputId}
            value={text}
            disabled={disabled}
            placeholder={placeholder}
            autoComplete="off"
            role="combobox"
            aria-expanded={show}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={show && options[active] ? `${listId}-${active}` : undefined}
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
                // Never submits the form: Enter only picks.
                e.preventDefault();
                if (show && options[active]) pick(options[active].slug);
              } else if (e.key === "Escape" && show) {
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
              aria-label={label}
              aria-multiselectable="true"
              className="absolute inset-x-0 top-full z-40 mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-ink/10 bg-white p-1.5 shadow-[0_24px_60px_-20px_rgb(8_44_41/0.45)]"
            >
              {options.length ? (
                options.map((c, i) => {
                  const on = chosen.includes(c.slug);
                  const firstOfRest = top.length > 0 && i === top.length;
                  return (
                    <li
                      key={c.slug}
                      id={`${listId}-${i}`}
                      role="option"
                      aria-selected={on}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setActive(i)}
                      onClick={() => pick(c.slug)}
                      className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-[0.92rem] ${i === active ? "bg-fog" : ""} ${firstOfRest ? "mt-1.5 border-t border-ink/10 pt-2.5" : ""}`}
                    >
                      <span>
                        {c.name}
                        {c.detail ? <span className="text-moss"> · {c.detail}</span> : null}
                        {c.draft ? <span className="text-[0.78rem] text-moss"> (draft)</span> : null}
                      </span>
                      {on ? <span className="text-[0.8rem] font-medium text-river">Picked ✓</span> : null}
                    </li>
                  );
                })
              ) : (
                <li className="px-3 py-2 text-[0.88rem] text-moss">
                  {!choices.length
                    ? `No ${noun}s yet.${add ? ` ${add.label}.` : ""}`
                    : text.trim()
                      ? `No ${noun} matches “${text.trim()}”${searchFilter ? " with these filters" : ""}.`
                      : `No ${noun} matches these filters.`}
                </li>
              )}
            </ul>
          ) : null}
        </div>
        {add ? (
          <a href={add.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[0.88rem] font-medium text-river underline underline-offset-4">
            {add.label} <ArrowUpRightIcon className="text-[0.8rem]" />
          </a>
        ) : null}
      </div>
      {error ? <p className="text-[0.85rem] text-alert">{error}</p> : <p className="text-[0.82rem] text-moss">{hint}</p>}
    </fieldset>
  );
}
