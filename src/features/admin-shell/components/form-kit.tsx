"use client";

/**
 * Building blocks for large admin edit forms (experiences now; tours, destinations
 * and pages later). The whole record lives in one state object; every field is
 * addressed by its path in it, e.g. ["packages", 0, "priceOptions", 1, "price"].
 *
 * Errors come back from zod (in the browser before saving, and from the server)
 * keyed by the same path joined with dots ("packages.0.priceOptions.1.price"), so
 * each field finds its own message.
 */
import { createContext, use, useEffect, useId, useRef, useState } from "react";
import { ADDRESS_CODE_LETTERS, addressNameFromTitle, type AddressCodeKind } from "@/content/address-codes";
import { inputClass, labelClass, secondaryButton } from "@/features/admin-shell/components/ui";
import { useConfirm } from "./confirm-dialog";
import { FilmButton } from "@/features/media/components/film-button";
import { PhotoButtons } from "@/features/media/components/photo-buttons";
import { thumbnailUrl } from "@/features/media/media-admin.schema";
import { ChevronDownIcon, CrossIcon, PlusIcon } from "@/ui/icons";

export type Path = readonly (string | number)[];

type Ctx = {
  data: unknown;
  /**
   * Sets the value at `path`. Pass a function to compute it from the latest value
   * (lists and tables, so quick clicks in a row each see the previous change).
   * Form values are never functions themselves.
   */
  set: (path: Path, value: unknown) => void;
  errors: Record<string, string>;
  disabled: boolean;
};

const EditorContext = createContext<Ctx | null>(null);
export const EditorProvider = EditorContext.Provider;

/** The form's state, for custom fields (the block editor). */
export function useEditor(): Ctx {
  const ctx = use(EditorContext);
  if (!ctx) throw new Error("Form fields must be inside <EditorProvider>.");
  return ctx;
}

export const pathKey = (path: Path) => path.join(".");
/** The DOM id of a field, so an error summary can jump to it. */
export const fieldId = (path: Path) => `f-${path.join("-")}`;

export function getAt(data: unknown, path: Path): unknown {
  let cur: unknown = data;
  for (const key of path) {
    if (cur === null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string | number, unknown>)[key];
  }
  return cur;
}

/** A copy of `data` with `value` at `path`. `undefined` removes the key (optional fields). */
export function setAt<T>(data: T, path: Path, value: unknown): T {
  if (!path.length) return value as T;
  const [key, ...rest] = path;
  const base: unknown = data ?? (typeof key === "number" ? [] : {});
  const copy = (Array.isArray(base) ? [...base] : { ...(base as object) }) as Record<string | number, unknown>;
  const next = setAt(copy[key!], rest, value);
  if (next === undefined && !Array.isArray(copy)) delete copy[key!];
  else copy[key!] = next;
  return copy as T;
}

function useField<T>(path: Path) {
  const { data, set, errors, disabled } = useEditor();
  return {
    value: getAt(data, path) as T | undefined,
    set: (v: unknown) => set(path, v),
    error: errors[pathKey(path)],
    id: fieldId(path),
    disabled,
  };
}

/** Label, the control, then its error or hint. */
export function FieldShell({ id, label, hint, error, wide, children }: { id: string; label: string; hint?: string; error?: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${wide ? "sm:col-span-2" : ""}`}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-[0.85rem] text-alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[0.82rem] text-moss">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export const describedBy = (id: string, error?: string, hint?: string) => (error ? `${id}-error` : hint ? `${id}-hint` : undefined);

/** One line of text. `optional`: an empty box removes the value. `nullable`: an empty box saves null. */
export function Text({
  path,
  label,
  hint,
  optional,
  nullable,
  placeholder,
  wide,
  maxLength,
}: {
  path: Path;
  label: string;
  hint?: string;
  optional?: boolean;
  nullable?: boolean;
  placeholder?: string;
  wide?: boolean;
  maxLength?: number;
}) {
  const f = useField<string | null>(path);
  const value = f.value ?? "";
  const shownHint = maxLength ? `${hint ? `${hint} ` : ""}${value.length}/${maxLength} characters.` : hint;
  return (
    <FieldShell id={f.id} label={label} hint={shownHint} error={f.error} wide={wide}>
      <input
        id={f.id}
        value={value}
        placeholder={placeholder}
        disabled={f.disabled}
        onChange={(e) => f.set(e.target.value === "" && (optional || nullable) ? (nullable ? null : undefined) : e.target.value)}
        aria-invalid={Boolean(f.error)}
        aria-describedby={describedBy(f.id, f.error, shownHint)}
        className={inputClass(Boolean(f.error))}
      />
    </FieldShell>
  );
}

/**
 * The address box of a NEW page in the client's address style (src/content/address-codes.ts):
 * staff write the name part, filled in from the title until they type in it themselves; the
 * code ("-t101") is added on the first save. `folder` is the address before it ("/tours/").
 */
export function CodedAddress({ path, titlePath, folder, kind, label = "Address" }: { path: Path; titlePath: Path; folder: string; kind: AddressCodeKind; label?: string }) {
  const { data, set } = useEditor();
  const f = useField<string | null>(path);
  const value = f.value ?? "";
  const title = String(getAt(data, titlePath) ?? "");
  const fromTitle = addressNameFromTitle(title);
  // Follows the title until staff type in the box (a box already filled counts as theirs).
  const [own, setOwn] = useState(() => Boolean(value));
  const key = pathKey(path);
  useEffect(() => {
    if (!own && value !== fromTitle) set(key.split("."), fromTitle);
  }, [own, value, fromTitle, set, key]);
  const hint = `Small letters, numbers and dashes, filled in from the title. The code is added when you first save, and the address can't be changed after that.`;
  return (
    <FieldShell id={f.id} label={label} hint={hint} error={f.error} wide>
      <input
        id={f.id}
        value={value}
        disabled={f.disabled}
        onChange={(e) => {
          setOwn(true);
          f.set(e.target.value.toLowerCase());
        }}
        aria-invalid={Boolean(f.error)}
        aria-describedby={describedBy(f.id, f.error, hint)}
        className={inputClass(Boolean(f.error))}
      />
      <p className="mt-2 text-[0.85rem] text-moss">
        Its page will be{" "}
        <span className="font-mono text-ink">
          {folder}
          {value || "…"}-{ADDRESS_CODE_LETTERS[kind]}
          <span title="The number is given when you save">___</span>/
        </span>
        {own && fromTitle && value !== fromTitle ? (
          <>
            {" "}
            <button type="button" className="underline underline-offset-2 hover:text-ink" onClick={() => setOwn(false)}>
              Fill from title again
            </button>
          </>
        ) : null}
      </p>
    </FieldShell>
  );
}

export const textareaClass = (invalid: boolean) => `${inputClass(invalid)} h-auto min-h-24 py-3 leading-relaxed`;

/** Several lines of text, kept as one value. */
export function LongText({ path, label, hint, optional, rows = 4, wide = true, maxLength }: { path: Path; label: string; hint?: string; optional?: boolean; rows?: number; wide?: boolean; maxLength?: number }) {
  const f = useField<string>(path);
  const value = f.value ?? "";
  const shownHint = maxLength ? `${hint ? `${hint} ` : ""}${value.length}/${maxLength} characters.` : hint;
  return (
    <FieldShell id={f.id} label={label} hint={shownHint} error={f.error} wide={wide}>
      <textarea
        id={f.id}
        rows={rows}
        value={value}
        disabled={f.disabled}
        onChange={(e) => f.set(optional && e.target.value === "" ? undefined : e.target.value)}
        aria-invalid={Boolean(f.error)}
        aria-describedby={describedBy(f.id, f.error, shownHint)}
        className={textareaClass(Boolean(f.error))}
      />
    </FieldShell>
  );
}

/**
 * A number. Empty = no value (left out if `optional`, else an error on save).
 * What was typed is kept while it isn't a number yet (e.g. "4."), so typing isn't fought.
 */
export function NumberField({
  path,
  label,
  hint,
  optional,
  nullable,
  step = 1,
  min,
  prefix,
}: {
  path: Path;
  label: string;
  hint?: string;
  optional?: boolean;
  /** An empty box saves null. */
  nullable?: boolean;
  step?: number;
  min?: number;
  prefix?: string;
}) {
  const f = useField<number | null>(path);
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft !== null && Number(draft) === f.value ? draft : f.value === undefined || f.value === null || Number.isNaN(f.value) ? (draft ?? "") : String(f.value);
  return (
    <FieldShell id={f.id} label={label} hint={hint} error={f.error}>
      <div className="relative">
        {prefix ? <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-moss">{prefix}</span> : null}
        <input
          id={f.id}
          inputMode={step < 1 ? "decimal" : "numeric"}
          value={shown}
          disabled={f.disabled}
          onChange={(e) => {
            const raw = e.target.value.trim();
            setDraft(raw);
            if (raw === "") f.set(nullable ? null : optional ? undefined : Number.NaN);
            else f.set(Number(raw));
          }}
          aria-invalid={Boolean(f.error)}
          aria-describedby={describedBy(f.id, f.error, hint)}
          min={min}
          className={`${inputClass(Boolean(f.error))} tabular-nums ${prefix ? "pl-9" : ""}`}
        />
      </div>
    </FieldShell>
  );
}

export function Select<V extends string>({
  path,
  label,
  hint,
  options,
  optional,
  emptyLabel = "None",
  wide,
}: {
  path: Path;
  label: string;
  hint?: string;
  options: readonly { value: V; label: string }[];
  optional?: boolean;
  /** The empty choice's words when `optional`. */
  emptyLabel?: string;
  wide?: boolean;
}) {
  const f = useField<V>(path);
  return (
    <FieldShell id={f.id} label={label} hint={hint} error={f.error} wide={wide}>
      <select
        id={f.id}
        value={f.value ?? ""}
        disabled={f.disabled}
        onChange={(e) => f.set(optional && e.target.value === "" ? undefined : e.target.value)}
        aria-invalid={Boolean(f.error)}
        className={`${inputClass(Boolean(f.error))} appearance-auto`}
      >
        {/* An empty value (e.g. a new item in a list of picks) shows "Choose…" instead of seeming to pick the first option. */}
        {optional || f.value === undefined || f.value === "" ? <option value="">{optional ? emptyLabel : "Choose…"}</option> : null}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

/** `fallback`: what an unset value means (shown ticked or not until someone changes it). */
export function Toggle({ path, label, hint, fallback = false }: { path: Path; label: string; hint?: string; fallback?: boolean }) {
  const f = useField<boolean>(path);
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-ink/10 bg-fog/40 p-4 has-[:disabled]:cursor-not-allowed sm:col-span-2">
      <input id={f.id} type="checkbox" checked={f.value ?? fallback} disabled={f.disabled} onChange={(e) => f.set(e.target.checked)} className="mt-1 size-4 accent-river" />
      <span>
        <span className="block font-medium">{label}</span>
        {hint ? <span className="block text-[0.85rem] text-moss">{hint}</span> : null}
        {f.error ? <span className="block text-[0.85rem] text-alert">{f.error}</span> : null}
      </span>
    </label>
  );
}

/**
 * A list of short texts, typed one per line (or one per paragraph with `paragraphs`).
 * Empty lines are dropped when saving; what was typed is kept while editing.
 */
export function Lines({ path, label, hint, paragraphs, rows = 4 }: { path: Path; label: string; hint?: string; paragraphs?: boolean; rows?: number }) {
  const f = useField<string[]>(path);
  const sep = paragraphs ? "\n\n" : "\n";
  const toList = (text: string) => (paragraphs ? text.split(/\n\s*\n/) : text.split("\n")).map((s) => s.trim()).filter(Boolean);
  const joined = (f.value ?? []).join(sep);
  const [text, setText] = useState(joined);
  // Show what was typed unless the saved list changed underneath (e.g. after a reload).
  const shown = toList(text).join(sep) === joined ? text : joined;
  // A list error ("needs at least one") or an error on one item ("lines.2").
  const itemError = Object.entries(useEditor().errors).find(([k]) => k.startsWith(`${pathKey(path)}.`))?.[1];
  const error = f.error ?? itemError;
  const fullHint = `${paragraphs ? "Leave an empty line between paragraphs." : "One per line."}${hint ? ` ${hint}` : ""}`;
  return (
    <FieldShell id={f.id} label={label} hint={fullHint} error={error} wide>
      <textarea
        id={f.id}
        rows={rows}
        value={shown}
        disabled={f.disabled}
        onChange={(e) => {
          setText(e.target.value);
          f.set(toList(e.target.value));
        }}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(f.id, error, fullHint)}
        className={textareaClass(Boolean(error))}
      />
    </FieldShell>
  );
}

/** Two or more fields side by side on wide screens. */
export function Row({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-5 sm:col-span-2 sm:grid-cols-2">{children}</div>;
}

/**
 * A collapsible card that opens itself when `openWhen` turns true (a new item, a failed save) and
 * then stays open: fixing the last error must not shut it under the person typing.
 */
export function HeldDetails({ openWhen, ...props }: { openWhen: boolean } & Omit<React.ComponentProps<"details">, "open" | "ref">) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (openWhen && ref.current) ref.current.open = true;
  }, [openWhen]);
  return <details ref={ref} {...props} />;
}

/** True inside an item of a List (or a block of an article): a list in there is one level down. */
export const InsideItem = createContext(false);

/**
 * A list of records (packages, days, reviews…): add, remove, move up/down.
 * Each item is a collapsible card. `title` names an item in its header.
 *
 * The bold dark line (client request, 24 Dec 2026) shows what is being edited: an item gets it
 * once opened, and the items inside an opened one (a day's stops) always have it.
 *
 * `heading`: for a list of big items that hold lists of their own (a tour's packages and days, 24
 * Dec 2026: the client couldn't see where the next one starts). Each gets a coloured bar with its
 * number ("Package 2 of 3"), which stays in view while its fields scroll, and an end line with
 * a Close button.
 */
export function List<T>({
  path,
  label,
  hint,
  make,
  title,
  min = 0,
  max,
  noAdd = false,
  addLabel = "Add",
  openNew = true,
  heading,
  children,
}: {
  path: Path;
  label: string;
  hint?: string;
  make: () => T;
  title: (item: T, index: number) => string;
  min?: number;
  /** No "Add" button once the list has this many. */
  max?: number;
  /** No "Add" button at all (items come from elsewhere, e.g. a picker). */
  noAdd?: boolean;
  addLabel?: string;
  /** Newly added items open; existing ones start closed. */
  openNew?: boolean;
  /** Big, clearly separate items: what one is called ("Package") and a short line under its name. */
  heading?: { noun: string; note?: (item: T) => string };
  children: (itemPath: Path, item: T, index: number) => React.ReactNode;
}) {
  const { data, set, errors, disabled } = useEditor();
  const items = (getAt(data, path) as T[] | undefined) ?? [];
  const key = pathKey(path);
  const listError = errors[key];
  const [added, setAdded] = useState(0);
  const headingId = useId();
  const confirm = useConfirm();
  const inner = use(InsideItem);

  const move = (from: number, to: number) => {
    const next = [...items];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item!);
    set(path, next);
  };

  return (
    <div role="group" aria-labelledby={headingId} className={`flex min-w-0 flex-col sm:col-span-2 ${heading ? "gap-6" : "gap-3"}`}>
      <div>
        <p id={headingId} className={labelClass}>
          {label} <span className="font-normal text-moss">({items.length})</span>
        </p>
        {hint ? <p className="text-[0.82rem] text-moss">{hint}</p> : null}
        {listError ? (
          <p id={fieldId(path)} tabIndex={-1} className="mt-1 text-[0.85rem] text-alert">
            {listError}
          </p>
        ) : null}
      </div>

      {items.map((item, i) => {
        const itemPath = [...path, i];
        const itemKey = pathKey(itemPath);
        const errorCount = Object.keys(errors).filter((k) => k === itemKey || k.startsWith(`${itemKey}.`)).length;
        const isNew = openNew && i >= items.length - added;
        const note = heading?.note?.(item);
        return (
          <HeldDetails
            key={i}
            openWhen={isNew || errorCount > 0}
            // Closed from far down (its bar stays in view): back to its bar, the next one right below it.
            onToggle={heading ? (e) => e.target === e.currentTarget && !e.currentTarget.open && e.currentTarget.scrollIntoView({ block: "nearest" }) : undefined}
            className={
              heading
                ? "scroll-mt-36 rounded-2xl border-2 border-river/35 bg-white open:border-river"
                : inner
                  ? "rounded-xl border-2 border-river bg-white"
                  : "rounded-xl border border-ink/12 bg-white open:border-2 open:border-river"
            }
          >
            <summary
              className={`flex cursor-pointer list-none items-center gap-3 select-none [&::-webkit-details-marker]:hidden ${
                // On wide screens it sticks right under the editor's own bar (Save), so the open item's name stays in view.
                heading ? "rounded-[0.85rem] lg:sticky lg:top-[8.25rem] lg:z-10 bg-[#d9ebe4] px-4 py-3.5 hover:bg-[#cfe5dc] [details[open]>&]:rounded-b-none" : "rounded-xl px-4 py-3 hover:bg-fog/50"
              }`}
            >
              <ChevronDownIcon className="shrink-0 text-moss transition-transform [details[open]>summary>&]:rotate-180" />
              {heading ? (
                <span className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
                  <span className="w-fit shrink-0 rounded-full bg-river px-3 py-1 text-[0.8rem] font-semibold text-white tabular-nums">
                    {heading.noun} {i + 1} of {items.length}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-display text-[1.08rem] font-semibold sm:truncate">{title(item, i)}</span>
                    {note ? <span className="block text-[0.82rem] text-moss sm:truncate lg:previewing:whitespace-normal">{note}</span> : null}
                  </span>
                </span>
              ) : (
                <span className="min-w-0 flex-1 truncate font-medium">
                  <span className="mr-2 font-mono text-[0.75rem] text-moss tabular-nums">{i + 1}</span>
                  {title(item, i)}
                </span>
              )}
              {errorCount ? <span className="rounded-full bg-alert/10 px-2 py-0.5 text-[0.75rem] font-medium text-alert">{errorCount} to fix</span> : null}
              {!disabled ? (
                <span className="flex shrink-0 items-center gap-0.5" onClick={(e) => e.preventDefault()}>
                  <IconButton label={`Move “${title(item, i)}” up`} disabled={i === 0} onClick={() => move(i, i - 1)}>
                    <ChevronDownIcon className="rotate-180" />
                  </IconButton>
                  <IconButton label={`Move “${title(item, i)}” down`} disabled={i === items.length - 1} onClick={() => move(i, i + 1)}>
                    <ChevronDownIcon />
                  </IconButton>
                  <IconButton
                    label={`Remove “${title(item, i)}”`}
                    danger
                    disabled={items.length <= min}
                    onClick={async () => {
                      const yes = await confirm({
                        title: `Remove “${title(item, i)}”?`,
                        text: "It goes when you save. Until then you can leave without saving to undo it.",
                        confirmLabel: "Remove",
                        danger: true,
                      });
                      if (yes) set(path, items.filter((_, j) => j !== i));
                    }}
                  >
                    <CrossIcon />
                  </IconButton>
                </span>
              ) : null}
            </summary>
            <div className="grid gap-5 border-t border-ink/10 p-4 sm:grid-cols-2 sm:p-5">
              <InsideItem value>{children(itemPath, item, i)}</InsideItem>
            </div>
            {heading ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-b-[0.85rem] border-t border-river/25 bg-[#d9ebe4]/55 px-4 py-2.5 text-[0.88rem] text-moss">
                <span className="min-w-0 truncate">
                  End of {heading.noun.toLowerCase()} {i + 1}: <span className="font-medium text-ink">{title(item, i)}</span>
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    const card = e.currentTarget.closest("details");
                    if (!card) return;
                    card.open = false;
                    card.querySelector("summary")?.focus({ preventScroll: true });
                  }}
                  className={`${secondaryButton} h-9 px-3.5 text-[0.86rem]`}
                >
                  Close {heading.noun.toLowerCase()} {i + 1}
                </button>
              </div>
            ) : null}
          </HeldDetails>
        );
      })}

      {!disabled && !noAdd && (max === undefined || items.length < max) ? (
        <button
          type="button"
          onClick={() => {
            set(path, [...items, make()]);
            setAdded((n) => n + 1);
          }}
          className={`${secondaryButton} h-10 w-fit px-4 text-[0.9rem]`}
        >
          <PlusIcon /> {addLabel}
        </button>
      ) : null}
    </div>
  );
}

/** A small square icon button (move, remove…). */
export function IconButton({ label, onClick, disabled, danger, children }: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`grid size-8 place-items-center rounded-lg text-[0.95rem] text-moss transition-colors hover:bg-ink/6 disabled:opacity-30 disabled:hover:bg-transparent ${danger ? "hover:text-alert" : "hover:text-ink"}`}
    >
      {children}
    </button>
  );
}

/**
 * An optional part (a meeting point, a reply): a tick box adds or removes it.
 * `nullable`: removing saves null (for parts the schema keeps as null when absent).
 */
export function Optional<T>({ path, label, make, nullable, children }: { path: Path; label: string; make: () => T; nullable?: boolean; children: React.ReactNode }) {
  const { data, set, disabled } = useEditor();
  const value = getAt(data, path);
  const present = value !== undefined && value !== null;
  return (
    <div className="flex flex-col gap-4 sm:col-span-2">
      <label className="flex w-fit cursor-pointer items-center gap-3 has-[:disabled]:cursor-not-allowed">
        <input type="checkbox" checked={present} disabled={disabled} onChange={(e) => set(path, e.target.checked ? make() : nullable ? null : undefined)} className="size-4 accent-river" />
        <span className={labelClass}>{label}</span>
      </label>
      {present ? <div className="grid gap-5 rounded-xl border border-ink/10 bg-fog/30 p-4 sm:grid-cols-2">{children}</div> : null}
    </div>
  );
}

const PAGE_ALT_HINT = "Leave empty to use the photo's description from the Gallery (edit it there and every page using the photo follows). Type here only to say something different on this page.";

/** One photo: its preview, "Choose from gallery" and "Upload", ✕ to take it off. No address to type (client request, 26 Dec 2026). */
export function OnePhoto({
  path,
  label,
  hint,
  onChange,
  uncropped,
  children,
}: {
  /** The photo's address. */
  path: Path;
  label: string;
  hint?: string;
  /** The chosen photo's address, or null when it is taken off. */
  onChange: (src: string | null) => void;
  /** Show the whole picture in the preview, for icons. */
  uncropped?: boolean;
  children?: React.ReactNode;
}) {
  const { data, errors, disabled } = useEditor();
  const src = getAt(data, path) as string | null | undefined;
  const id = fieldId(path);
  const error = errors[pathKey(path)];
  return (
    <div id={id} tabIndex={-1} role="group" aria-labelledby={`${id}-label`} className="grid gap-4 sm:col-span-2 sm:grid-cols-[8rem_minmax(0,1fr)]">
      <div className={`relative aspect-[4/3] w-32 overflow-clip rounded-lg border bg-fog ${error ? "border-alert" : "border-ink/10"}`}>
        {src ? (
          <>
            <PhotoThumb key={src} src={src} uncropped={uncropped} />
            {!disabled ? <RemovePhoto label={`Remove ${label.toLowerCase()}`} onClick={() => onChange(null)} /> : null}
          </>
        ) : (
          <span className="grid size-full place-items-center text-[0.78rem] text-moss">No photo</span>
        )}
      </div>
      <div className="grid min-w-0 content-start gap-4">
        <div className="flex flex-col gap-1.5">
          <p id={`${id}-label`} className={labelClass}>
            {label}
          </p>
          <PhotoButtons disabled={disabled} onPick={(photo) => onChange(photo.url)} />
          {error ? <p className="text-[0.85rem] text-alert">{error}</p> : hint ? <p className="text-[0.82rem] text-moss">{hint}</p> : null}
        </div>
        {children}
      </div>
    </div>
  );
}

/** ✕ on a photo's corner. */
export function RemovePhoto({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="absolute top-1 right-1 grid size-7 place-items-center rounded-full bg-ink/75 text-[0.8rem] text-white transition-colors hover:bg-alert disabled:hidden"
    >
      <CrossIcon />
    </button>
  );
}

/** A photo's small copy; the photo itself when there is none. */
export function PhotoThumb({ src, uncropped }: { src: string; uncropped?: boolean }) {
  const [whole, setWhole] = useState(false);
  if (!/^(\/|https:\/\/)/.test(src)) return null;
  return (
    // Whatever address is saved; next/image would refuse unknown hosts.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={whole || !src.startsWith("/") ? src : thumbnailUrl(src)} alt="" loading="lazy" draggable={false} onError={() => setWhole(true)} className={`size-full ${uncropped ? "object-contain p-1.5" : "object-cover"}`} />
  );
}

/**
 * One photo address. `altPath`: this page's own description of the photo. Choosing a photo empties
 * it, so the page uses the photo's Gallery description (image SEO) until someone types one here.
 */
export function PhotoField({ path, altPath, label = "Photo", hint, nullable, uncropped }: { path: Path; altPath?: Path; label?: string; hint?: string; nullable?: boolean; uncropped?: boolean }) {
  const { set } = useEditor();
  return (
    <OnePhoto
      path={path}
      label={label}
      hint={hint}
      uncropped={uncropped}
      onChange={(src) => {
        set(path, src ?? (nullable ? null : ""));
        if (altPath) set(altPath, "");
      }}
    />
  );
}

const FILM_HINT = "Upload a film, or paste a direct link ending in .mp4 or .webm (a YouTube link won't play). MP4 or WebM, at most 10 MB; 10 to 20 seconds is plenty. It plays muted and loops.";

/** A background film: its address, "Upload film" that fills it in, and a small preview that says when the film can't play. */
export function FilmField({ path, label = "Film address", hint, placeholder, maxLength }: { path: Path; label?: string; hint?: string; placeholder?: string; maxLength?: number }) {
  const { data, set, disabled } = useEditor();
  const src = ((getAt(data, path) as string | undefined) ?? "").trim();
  const [failed, setFailed] = useState("");
  const address = /^(\/|https:\/\/)\S/.test(src);
  return (
    <div className="flex flex-col gap-3 sm:col-span-2">
      <Text
        path={path}
        label={label}
        placeholder={placeholder}
        maxLength={maxLength}
        hint={hint ? `${FILM_HINT} ${hint}` : FILM_HINT}
      />
      <FilmButton disabled={disabled} onUpload={(url) => set(path, url)} />
      {address && failed === src ? <p className="text-[0.85rem] text-alert">This address doesn&apos;t play as a film, so the page would show the photos instead.</p> : null}
      {address && failed !== src ? (
        <video key={src} src={src} muted playsInline controls preload="metadata" onError={() => setFailed(src)} aria-label="Film preview" className="aspect-video w-full max-w-64 rounded-xl bg-fog object-cover" />
      ) : null}
    </div>
  );
}

/** A photo with this page's own description of it (empty = the Gallery's). */
export function ImageFields({ path, label = "Photo" }: { path: Path; label?: string }) {
  const { data, set } = useEditor();
  return (
    <OnePhoto
      path={[...path, "src"]}
      label={label}
      onChange={(src) => {
        set([...path, "src"], src ?? "");
        set([...path, "alt"], "");
      }}
    >
      {getAt(data, [...path, "src"]) ? <PhotoAlt path={[...path, "alt"]} /> : null}
    </OnePhoto>
  );
}

/** This page's own description of a photo; empty = the Gallery's. */
export function PhotoAlt({ path }: { path: Path }) {
  return <Text path={path} label="Description on this page (optional)" hint={PAGE_ALT_HINT} />;
}

/** Optional share photo in a Search engines box: empty = `fallback`. */
export function SharePhotoField({ path, fallback }: { path: Path; fallback: string }) {
  return (
    <>
      <Optional path={path} label="Use its own share photo" make={() => ({ src: "", alt: "" })}>
        <ImageFields path={path} label="Share photo" />
      </Optional>
      <p className="text-[0.85rem] text-moss sm:col-span-2">
        The picture Google, WhatsApp and Facebook show with a link to this page. Without its own, {fallback}. A wide photo works best (about 1200 × 630).
      </p>
    </>
  );
}

/**
 * Pick any number from a fixed list (e.g. a tour's themes from the destination's own
 * theme list), as tick boxes. Saves the chosen ids in the list's order. A saved id
 * that is no longer in the list stays visible, marked, so it can be unticked.
 */
/**
 * True when the typed letters start the label or any word in it ("me" → Meghalaya, "pra" →
 * Arunachal Pradesh). A marker in brackets at the end, such as "(draft)", isn't searched.
 */
function startsAWord(label: string, typed: string): boolean {
  const q = typed.trim().toLowerCase();
  if (!q) return true;
  const text = label.toLowerCase().replace(/\s*\([^)]*\)\s*$/, "");
  return text.startsWith(q) || text.split(/[\s\-–/]+/).some((word) => word.startsWith(q));
}

/**
 * Ticks for a long list (Destinations, 15 Dec 2026): the ticked ones as chips (✕ unticks),
 * and a search box whose drop-down lists the matches as you type; picking one ticks or
 * unticks it and closes the list. Stores the same as `Choices`: values in the options' order.
 */
export function SearchChoices({
  path,
  label,
  hint,
  options,
  placeholder = "Type to search…",
}: {
  path: Path;
  label: string;
  hint?: string;
  options: readonly { value: string; label: string }[];
  placeholder?: string;
}) {
  const f = useField<string[]>(path);
  const { errors } = useEditor();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const blurTimer = useRef<number | undefined>(undefined);
  const chosen = f.value ?? [];
  const known = new Set(options.map((o) => o.value));
  const all = [...options, ...chosen.filter((v) => !known.has(v)).map((v) => ({ value: v, label: `${v} (not in the list)` }))];
  const error = f.error ?? Object.entries(errors).find(([k]) => k.startsWith(`${pathKey(path)}.`))?.[1];
  const matches = options.filter((o) => startsAWord(o.label, text));
  const listId = `${f.id}-list`;
  const inputId = `${f.id}-search`;
  const show = open && !f.disabled;

  const toggle = (value: string) => {
    const next = new Set(chosen);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    f.set(all.map((o) => o.value).filter((v) => next.has(v)));
  };
  const pick = (value: string) => {
    toggle(value);
    setText("");
    setOpen(false);
    setActive(0);
  };

  return (
    <fieldset id={f.id} tabIndex={-1} className="flex min-w-0 flex-col gap-2 sm:col-span-2">
      <legend className={`${labelClass} mb-1`}>{label}</legend>
      {chosen.length ? (
        <ul className="flex flex-wrap gap-2" aria-label={`Ticked ${label.toLowerCase()}`}>
          {all
            .filter((o) => chosen.includes(o.value))
            .map((o) => (
              <li
                key={o.value}
                className={`flex items-center gap-1.5 rounded-full border py-1 pr-1.5 pl-3 text-[0.88rem] ${known.has(o.value) ? "border-river bg-river/8 text-ink" : "border-alert/40 text-alert"}`}
              >
                {o.label}
                <button
                  type="button"
                  disabled={f.disabled}
                  onClick={() => toggle(o.value)}
                  aria-label={`Untick ${o.label}`}
                  className="grid size-5 place-items-center rounded-full text-moss transition-colors hover:bg-ink/10 hover:text-ink disabled:cursor-not-allowed"
                >
                  <CrossIcon className="text-[0.7rem]" />
                </button>
              </li>
            ))}
        </ul>
      ) : (
        <p className="text-[0.85rem] text-moss">None ticked yet.</p>
      )}
      <div className="relative max-w-md">
        <label htmlFor={inputId} className="sr-only">
          Search {label.toLowerCase()}
        </label>
        <input
          id={inputId}
          value={text}
          disabled={f.disabled}
          placeholder={placeholder}
          autoComplete="off"
          role="combobox"
          aria-expanded={show}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={show && matches[active] ? `${listId}-${active}` : undefined}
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
              if (matches.length) setActive((a) => (a + 1) % matches.length);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              if (matches.length) setActive((a) => (a <= 0 ? matches.length - 1 : a - 1));
            } else if (e.key === "Enter") {
              // Never submits the form: Enter only picks.
              e.preventDefault();
              if (show && matches[active]) pick(matches[active].value);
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
            {matches.length ? (
              matches.map((o, i) => {
                const on = chosen.includes(o.value);
                return (
                  <li
                    key={o.value}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={on}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => pick(o.value)}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-[0.92rem] ${i === active ? "bg-fog" : ""}`}
                  >
                    <span>{o.label}</span>
                    {on ? <span className="text-[0.8rem] font-medium text-river">Ticked ✓</span> : null}
                  </li>
                );
              })
            ) : (
              <li className="px-3 py-2 text-[0.88rem] text-moss">Nothing starts with “{text.trim()}”.</li>
            )}
          </ul>
        ) : null}
      </div>
      {error ? <p className="text-[0.85rem] text-alert">{error}</p> : hint ? <p className="text-[0.82rem] text-moss">{hint}</p> : null}
    </fieldset>
  );
}

/**
 * One choice from a long list, picked by typing (a route's cab page, 20 Dec 2026): the picked
 * one shows as a chip (✕ clears it, saved as null); the search box finds by the first letters
 * of any words, so "guw shi" finds "Guwahati to Shillong Cabs". Picking again replaces it.
 */
export function SearchPick({
  path,
  label,
  hint,
  options,
  placeholder = "Type to search…",
  emptyText = "None picked.",
  unset = false,
}: {
  path: Path;
  label: string;
  hint?: string;
  options: readonly { value: string; label: string }[];
  placeholder?: string;
  emptyText?: string;
  /** ✕ leaves the field out instead of saving null (for an optional text). */
  unset?: boolean;
}) {
  const f = useField<string | null | undefined>(path);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const blurTimer = useRef<number | undefined>(undefined);
  const picked = f.value || null;
  const pickedOption = picked ? (options.find((o) => o.value === picked) ?? { value: picked, label: `${picked} (not in the list)` }) : null;
  const words = text.trim().split(/\s+/).filter(Boolean);
  const matches = options.filter((o) => words.every((w) => startsAWord(o.label, w)));
  const listId = `${f.id}-list`;
  const inputId = `${f.id}-search`;
  const show = open && !f.disabled;

  const pick = (value: string) => {
    f.set(value);
    setText("");
    setOpen(false);
    setActive(0);
  };

  return (
    <fieldset id={f.id} tabIndex={-1} className="flex min-w-0 flex-col gap-2 sm:col-span-2">
      <legend className={`${labelClass} mb-1`}>{label}</legend>
      {pickedOption ? (
        <div className="flex">
          <span
            className={`flex items-center gap-1.5 rounded-full border py-1 pr-1.5 pl-3 text-[0.88rem] ${options.some((o) => o.value === picked) ? "border-river bg-river/8 text-ink" : "border-alert/40 text-alert"}`}
          >
            {pickedOption.label}
            <button
              type="button"
              disabled={f.disabled}
              onClick={() => f.set(unset ? undefined : null)}
              aria-label={`Remove ${pickedOption.label}`}
              className="grid size-5 place-items-center rounded-full text-moss transition-colors hover:bg-ink/10 hover:text-ink disabled:cursor-not-allowed"
            >
              <CrossIcon className="text-[0.7rem]" />
            </button>
          </span>
        </div>
      ) : (
        <p className="text-[0.85rem] text-moss">{emptyText}</p>
      )}
      <div className="relative max-w-md">
        <label htmlFor={inputId} className="sr-only">
          Search {label.toLowerCase()}
        </label>
        <input
          id={inputId}
          value={text}
          disabled={f.disabled}
          placeholder={picked ? "Type to pick a different one…" : placeholder}
          autoComplete="off"
          role="combobox"
          aria-expanded={show}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={show && matches[active] ? `${listId}-${active}` : undefined}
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
              if (matches.length) setActive((a) => (a + 1) % matches.length);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              if (matches.length) setActive((a) => (a <= 0 ? matches.length - 1 : a - 1));
            } else if (e.key === "Enter") {
              // Never submits the form: Enter only picks.
              e.preventDefault();
              if (show && matches[active]) pick(matches[active].value);
            } else if (e.key === "Escape" && show) {
              e.preventDefault();
              setOpen(false);
            }
          }}
          className={`${inputClass(Boolean(f.error))} h-10 px-3`}
        />
        {show ? (
          <ul
            id={listId}
            role="listbox"
            aria-label={label}
            className="absolute inset-x-0 top-full z-40 mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-ink/10 bg-white p-1.5 shadow-[0_24px_60px_-20px_rgb(8_44_41/0.45)]"
          >
            {matches.length ? (
              matches.map((o, i) => {
                const on = o.value === picked;
                return (
                  <li
                    key={o.value}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={on}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => pick(o.value)}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-[0.92rem] ${i === active ? "bg-fog" : ""}`}
                  >
                    <span>{o.label}</span>
                    {on ? <span className="text-[0.8rem] font-medium text-river">Picked ✓</span> : null}
                  </li>
                );
              })
            ) : (
              <li className="px-3 py-2 text-[0.88rem] text-moss">Nothing matches “{text.trim()}”.</li>
            )}
          </ul>
        ) : null}
      </div>
      {f.error ? <p className="text-[0.85rem] text-alert">{f.error}</p> : hint ? <p className="text-[0.82rem] text-moss">{hint}</p> : null}
    </fieldset>
  );
}

/** Tick boxes for a list of ids. `locked` ones always show ticked and can't be unticked (an attraction's Attractions page). */
export function Choices({
  path,
  label,
  hint,
  options,
  locked = [],
  tickOrder = false,
}: {
  path: Path;
  label: string;
  hint?: string;
  options: readonly { value: string; label: string }[];
  locked?: readonly string[];
  /** Save them in the order they were ticked (the first one matters), not the list's. */
  tickOrder?: boolean;
}) {
  const f = useField<string[]>(path);
  const { errors } = useEditor();
  const chosen = f.value ?? [];
  const known = new Set(options.map((o) => o.value));
  const all = [...options, ...chosen.filter((v) => !known.has(v)).map((v) => ({ value: v, label: `${v} (not in the list)` }))];
  const error = f.error ?? Object.entries(errors).find(([k]) => k.startsWith(`${pathKey(path)}.`))?.[1];
  const toggle = (value: string, on: boolean) => {
    const next = new Set(chosen);
    if (on) next.add(value);
    else next.delete(value);
    f.set(tickOrder ? [...next] : all.map((o) => o.value).filter((v) => next.has(v)));
  };
  return (
    <fieldset id={f.id} tabIndex={-1} className="flex min-w-0 flex-col gap-2 sm:col-span-2">
      <legend className={`${labelClass} mb-1`}>{label}</legend>
      {all.length ? (
        <div className="flex flex-wrap gap-2">
          {all.map((o) => {
            const fixed = locked.includes(o.value);
            const on = fixed || chosen.includes(o.value);
            return (
              <label
                key={o.value}
                className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-[0.88rem] transition-colors has-[:disabled]:cursor-not-allowed has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-mandarin ${
                  on ? "border-river bg-river/8 text-ink" : "border-ink/15 text-moss hover:border-ink/30"
                } ${known.has(o.value) ? "" : "border-alert/40 text-alert"}`}
              >
                <input type="checkbox" checked={on} disabled={f.disabled || fixed} onChange={(e) => toggle(o.value, e.target.checked)} className="size-3.5 accent-river" />
                {o.label}
              </label>
            );
          })}
        </div>
      ) : (
        <p className="text-[0.85rem] text-moss">Nothing to choose from yet.</p>
      )}
      {error ? <p className="text-[0.85rem] text-alert">{error}</p> : hint ? <p className="text-[0.82rem] text-moss">{hint}</p> : null}
    </fieldset>
  );
}
