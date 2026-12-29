"use client";

/**
 * Where a link goes, picked by search instead of typed (client decisions, 17 Dec 2026): in a
 * destination's Explore links and Nearby cards and an experience's link blocks. Type a few
 * letters to find any page of the site; the filters above the results (All, Tours, Experiences,
 * Destinations, Attractions, Cabs, Guides, Blog, Lists) narrow it to one kind. Stores the page's
 * address at `path`. Explore links and experience link blocks show the picked page's title as
 * their text; Nearby cards keep their own typed name.
 *
 * A saved address that isn't a live page any more shows in red: the website hides that link
 * until a live page is picked (or the page is live again).
 */
import { createContext, use, useEffect, useRef, useState } from "react";
import { fieldId, getAt, pathKey, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { inputClass, labelClass } from "@/features/admin-shell/components/ui";
import { LINK_FILTERS, type LinkablePage, type LinkType } from "../link-page.types";

const LinkPages = createContext<readonly LinkablePage[]>([]);

/** Gives the page pickers inside it every linkable page (the editor's page loads them). */
export function LinkPagesProvider({ pages, children }: { pages: readonly LinkablePage[]; children: React.ReactNode }) {
  return <LinkPages value={pages}>{children}</LinkPages>;
}

/** Every linkable page, for showing a saved link by its page's title. */
export function useLinkPages(): readonly LinkablePage[] {
  return use(LinkPages);
}

const norm = (s: string) => s.trim().toLowerCase();
const wordsOf = (s: string) => norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Every typed word must start a word of the title or its extra words, or sit in the address. */
function matches(page: LinkablePage, typed: string): boolean {
  const tokens = wordsOf(typed);
  if (!tokens.length) return true;
  const words = [...wordsOf(page.title), ...wordsOf(page.words)];
  const address = norm(page.href);
  return tokens.every((t) => words.some((w) => w.startsWith(t)) || address.includes(t));
}

/** Matches on the title first, then the rest; each group in the list's order. */
function rank(pages: readonly LinkablePage[], typed: string): LinkablePage[] {
  const tokens = wordsOf(typed);
  const inTitle = (p: LinkablePage) => tokens.length > 0 && tokens.every((t) => wordsOf(p.title).some((w) => w.startsWith(t)));
  const found = pages.filter((p) => matches(p, typed));
  return [...found.filter(inTitle), ...found.filter((p) => !inTitle(p))];
}

export function PageLinkPicker({
  path,
  label = "Page",
  only,
}: {
  path: Path;
  label?: string;
  /** Offer only these kinds of page, without the filters (Related destinations: destinations only, 18 Dec 2026). */
  only?: readonly LinkType[];
}) {
  const allPages = use(LinkPages);
  const pages = only ? allPages.filter((p) => only.includes(p.type)) : allPages;
  const { data, set, errors, disabled } = useEditor();
  const value = (getAt(data, path) as string | undefined) ?? "";
  const picked = pages.find((p) => p.href === value);
  // A saved page that is live but not of an allowed kind (a Related destinations card that opens /tours/).
  const wrongKind = !picked && only ? allPages.find((p) => p.href === value) : undefined;
  const [changing, setChanging] = useState(false);
  const id = fieldId(path);
  const error = errors[pathKey(path)];
  const searching = !value || changing;

  return (
    <div className="flex min-w-0 flex-col gap-1.5 sm:col-span-2">
      <label htmlFor={searching ? `${id}-search` : id} className={labelClass}>
        {label}
      </label>

      {!searching ? (
        <div
          id={id}
          tabIndex={-1}
          className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border px-4 py-3 ${picked ? "border-river/40 bg-river/6" : "border-alert/50 bg-alert/5"}`}
        >
          <span className="flex min-w-0 flex-col gap-0.5">
            {picked ? (
              <>
                <span className="text-[0.95rem] font-medium">
                  Opens: {picked.title} <span className="rounded-full bg-ink/8 px-2 py-0.5 text-[0.75rem] font-medium text-moss">{picked.type}</span>
                </span>
                <span className="truncate font-mono text-[0.8rem] text-moss">{value}</span>
              </>
            ) : wrongKind ? (
              <>
                <span className="text-[0.92rem] font-medium text-alert">
                  This opens {wrongKind.title}, which isn&apos;t {only?.length === 1 ? `a ${only[0]!.toLowerCase()}` : "allowed here"}, so the website hides it.
                </span>
                <span className="truncate font-mono text-[0.8rem] text-moss">{value}</span>
                <span className="text-[0.82rem] text-moss">Pick a {only?.length === 1 ? only[0]!.toLowerCase() : "page"}, or remove it.</span>
              </>
            ) : (
              <>
                <span className="text-[0.92rem] font-medium text-alert">This page isn&apos;t on the site any more, so the website hides this link.</span>
                <span className="truncate font-mono text-[0.8rem] text-moss">{value}</span>
                <span className="text-[0.82rem] text-moss">Pick another page, or remove the link. If the page is published again, the link comes back.</span>
              </>
            )}
          </span>
          {!disabled ? (
            <button type="button" onClick={() => setChanging(true)} className="shrink-0 text-[0.88rem] font-medium text-river underline underline-offset-4">
              Change page
            </button>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <PageSearchBox
            id={id}
            pages={pages}
            filters={!only}
            placeholder={only?.length === 1 ? `Find a ${only[0]!.toLowerCase()}…` : undefined}
            chosen={value ? [value] : []}
            invalid={Boolean(error)}
            focused={changing}
            onEscape={() => value && setChanging(false)}
            onPick={(page) => {
              set(path, page.href);
              setChanging(false);
            }}
          />
          {value && changing ? (
            <button type="button" onClick={() => setChanging(false)} className="self-start text-[0.85rem] text-moss underline underline-offset-4 hover:text-ink">
              Keep the current page
            </button>
          ) : null}
        </div>
      )}
      {error ? <p className="text-[0.85rem] text-alert">{error}</p> : null}
    </div>
  );
}

/** The search itself: the kind filters, the box and its results. `id` + "-search" is the box's id. */
export function PageSearchBox({
  id,
  label,
  pages,
  filters = true,
  placeholder,
  chosen,
  invalid = false,
  focused = false,
  keepOpen = false,
  onPick,
  onEscape,
}: {
  id: string;
  /** For screen readers, when no visible label points at the box. */
  label?: string;
  pages: readonly LinkablePage[];
  filters?: boolean;
  /** While the filter is All; else it names the filter. */
  placeholder?: string;
  /** Addresses already picked, marked in the results. */
  chosen: readonly string[];
  invalid?: boolean;
  /** Puts the cursor in the box, ready to type. */
  focused?: boolean;
  /** Stays open after a pick, to pick several. */
  keepOpen?: boolean;
  onPick: (page: LinkablePage) => void;
  /** Escape with the results already closed. */
  onEscape?: () => void;
}) {
  const { disabled } = useEditor();
  const [text, setText] = useState("");
  const [filter, setFilter] = useState("All");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const blurTimer = useRef<number | undefined>(undefined);
  const input = useRef<HTMLInputElement>(null);
  const listId = `${id}-list`;
  const types = filters ? LINK_FILTERS.find((f) => f.label === filter)?.types : undefined;
  const options = rank(types ? pages.filter((p) => types.includes(p.type)) : pages, text).slice(0, 50);
  const show = open && !disabled;

  // "Change page" lands in the search box, ready to type.
  useEffect(() => {
    if (focused) input.current?.focus();
  }, [focused]);

  const pick = (page: LinkablePage) => {
    onPick(page);
    if (keepOpen) return;
    setOpen(false);
    setText("");
    setActive(0);
  };

  return (
    <>
      {filters ? (
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Show only">
        {["All", ...LINK_FILTERS.map((f) => f.label)].map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setFilter(f);
              setActive(0);
              setOpen(true);
            }}
            className={`rounded-full border px-3 py-1 text-[0.82rem] font-medium transition-colors disabled:cursor-not-allowed ${
              filter === f ? "border-ink bg-ink text-fog" : "border-ink/15 text-moss hover:border-ink/40 hover:text-ink"
            }`}
          >
            {f}
          </button>
        ))}
      </div>
      ) : null}
      <div className="relative w-full max-w-xl">
        <input
          id={`${id}-search`}
          ref={input}
          value={text}
          disabled={disabled}
          aria-label={label}
          placeholder={filter === "All" ? (placeholder ?? "Find a page, e.g. things to do in Shillong") : `Find in ${filter.toLowerCase()}…`}
          autoComplete="off"
          role="combobox"
          aria-expanded={show}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={show && options[active] ? `${listId}-${active}` : undefined}
          aria-invalid={invalid}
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
              if (show && options[active]) pick(options[active]);
            } else if (e.key === "Escape") {
              e.preventDefault();
              if (show) setOpen(false);
              else onEscape?.();
            }
          }}
          className={`${inputClass(invalid)} h-10 px-3`}
        />
        {show ? (
          <ul
            id={listId}
            role="listbox"
            aria-label="Pages"
            aria-multiselectable={keepOpen || undefined}
            className="absolute inset-x-0 top-full z-40 mt-1.5 max-h-80 overflow-y-auto rounded-xl border border-ink/10 bg-white p-1.5 shadow-[0_24px_60px_-20px_rgb(8_44_41/0.45)]"
          >
            {options.length ? (
              options.map((p, i) => (
                <li
                  key={p.href}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={chosen.includes(p.href)}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(p)}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-[0.92rem] ${i === active ? "bg-fog" : ""}`}
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate">{p.title}</span>
                    <span className="truncate font-mono text-[0.75rem] text-moss">{p.href}</span>
                  </span>
                  {keepOpen && chosen.includes(p.href) ? <span className="shrink-0 text-[0.8rem] font-medium text-river">Added ✓</span> : <span className="shrink-0 rounded-full bg-ink/8 px-2 py-0.5 text-[0.75rem] font-medium text-moss">{p.type}</span>}
                </li>
              ))
            ) : (
              <li className="px-3 py-2 text-[0.88rem] text-moss">{text.trim() ? `No page matches “${text.trim()}”${filter === "All" ? "" : ` in ${filter.toLowerCase()}`}.` : "No pages in this group."}</li>
            )}
          </ul>
        ) : null}
      </div>
    </>
  );
}
