"use client";

/**
 * The block editor: a page's free text as a list of blocks (paragraph, list, heading,
 * table…), each added, edited, moved and removed on its own. Built for tours; cab
 * pages and the other pages reuse it with their own block kinds (`BlockKind`).
 *
 * Works inside <EditorProvider> like every form-kit field: blocks live in the form's
 * state at `path`, and zod errors (e.g. "main.2.blocks.4.content.0.href") show on the
 * block and the field they belong to.
 *
 * Text with bold and links is edited as plain text with marks (see inline-markup.ts):
 * **bold** and [link text](/address/). The Bold and Link buttons add the marks.
 */
import { useId, useRef, useState } from "react";
import { labelClass, secondaryButton } from "@/features/admin-shell/components/ui";
import { ChevronDownIcon, CrossIcon, PlusIcon } from "@/ui/icons";
import { markupToRuns, runsToMarkup, type Run } from "../inline-markup";
import { useConfirm } from "./confirm-dialog";
import { describedBy, FieldShell, fieldId, getAt, HeldDetails, IconButton, InsideItem, pathKey, textareaClass, useEditor, type Path } from "./form-kit";

/** One kind of block the editor can add. */
export type BlockKind = {
  /** The block's `type` value, e.g. "p". */
  type: string;
  /** What the editor calls it, e.g. "Paragraph". */
  label: string;
  /** A new, empty block of this kind. */
  make: () => object;
  /** One line about a block, shown when it is closed. */
  summary: (block: never) => string;
  /** The block's fields; `path` is the block's own path. */
  fields: (path: Path) => React.ReactNode;
};

type Block = Record<string, unknown>;

/** First error at `path` or inside it. */
function errorWithin(errors: Record<string, string>, path: Path): string | undefined {
  const key = pathKey(path);
  return errors[key] ?? Object.entries(errors).find(([k]) => k.startsWith(`${key}.`))?.[1];
}

/** Short text for a closed block: the first words, cut to fit. */
export function shorten(text: string, max = 90): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

/** The plain words of some runs (no marks), for summaries. */
export const runsText = (runs: readonly Run[] | undefined) => (runs ?? []).map((r) => r.text).join("");

/**
 * A list of blocks. Each is a card that opens to its fields; new blocks and blocks with
 * errors open by themselves. Blocks can be moved up and down, removed (asks first), and
 * added at the end or right after another one.
 */
export function BlockList({
  path,
  label,
  hint,
  kinds,
  typeKey = "type",
  noun = "block",
  outline,
}: {
  path: Path;
  label: string;
  hint?: string;
  kinds: readonly BlockKind[];
  /** The field that names a block's kind ("type"; tour page sections use "kind"). */
  typeKey?: string;
  /** What one item is called in button labels ("block", "section"). */
  noun?: string;
  /**
   * Which blocks are headings, for an outline above a long list: each heading becomes a
   * button that scrolls to it and opens it, and heading rows stand out in the list.
   */
  outline?: (block: Block) => { text: string; level: number } | null;
}) {
  const { data, set, errors, disabled } = useEditor();
  const blocks = (getAt(data, path) as Block[] | undefined) ?? [];
  const byType = new Map(kinds.map((k) => [k.type, k]));
  const headingId = useId();
  const confirm = useConfirm();
  // Blocks added in this visit, by position, so they open.
  const [opened, setOpened] = useState<Set<number>>(new Set());
  const listError = errors[pathKey(path)];
  const itemId = (i: number) => `${headingId}-item-${i}`;
  const headings = outline ? blocks.flatMap((b, i) => { const h = outline(b); return h ? [{ ...h, i }] : []; }) : [];
  const jump = (i: number) => {
    const el = document.getElementById(itemId(i));
    if (!el) return;
    const details = el.querySelector("details");
    if (details) details.open = true;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    el.querySelector("summary")?.focus({ preventScroll: true });
  };

  // Each change works on the latest list, so quick clicks in a row all count.
  const update = (change: (list: Block[]) => Block[]) => set(path, (current: Block[] | undefined) => change([...(current ?? [])]));

  const insert = (at: number, kind: BlockKind) => {
    update((next) => {
      next.splice(at, 0, kind.make() as Block);
      return next;
    });
    setOpened((s) => new Set([...[...s].map((i) => (i >= at ? i + 1 : i)), at]));
  };
  const move = (from: number, to: number) => {
    update((next) => {
      const [b] = next.splice(from, 1);
      next.splice(to, 0, b!);
      return next;
    });
    setOpened((s) => new Set([...s].map((i) => (i === from ? to : i === to ? from : i))));
  };
  const remove = async (i: number, name: string) => {
    const yes = await confirm({
      title: `Remove this ${name.toLowerCase()}?`,
      text: "It goes when you save. Until then you can leave without saving to undo it.",
      confirmLabel: "Remove",
      danger: true,
    });
    if (!yes) return;
    update((list) => list.filter((_, j) => j !== i));
    setOpened((s) => new Set([...s].filter((j) => j !== i).map((j) => (j > i ? j - 1 : j))));
  };

  return (
    <div role="group" aria-labelledby={headingId} className="flex min-w-0 flex-col gap-3 sm:col-span-2">
      <div>
        <p id={headingId} className={labelClass}>
          {label} <span className="font-normal text-moss">({blocks.length})</span>
        </p>
        {hint ? <p className="text-[0.82rem] text-moss">{hint}</p> : null}
        {listError ? (
          <p id={fieldId(path)} tabIndex={-1} className="mt-1 text-[0.85rem] text-alert">
            {listError}
          </p>
        ) : null}
      </div>

      {headings.length >= 3 ? (
        <details className="rounded-xl border border-ink/12 bg-fog/40">
          <summary className="cursor-pointer list-none px-4 py-2.5 text-[0.9rem] font-medium select-none [&::-webkit-details-marker]:hidden">
            Outline: jump to a heading <span className="font-normal text-moss">({headings.length})</span>
          </summary>
          <ol className="flex max-h-80 flex-col gap-0.5 overflow-y-auto border-t border-ink/10 p-2">
            {headings.map((h) => (
              <li key={h.i} style={{ paddingLeft: `${Math.max(0, h.level - 2) * 1.25}rem` }}>
                <button
                  type="button"
                  onClick={() => jump(h.i)}
                  className={`w-full truncate rounded-md px-2 py-1 text-left text-[0.88rem] hover:bg-white ${h.level <= 2 ? "font-medium text-ink" : "text-moss"}`}
                >
                  {h.text || <em>Empty heading</em>} <span className="text-[0.75rem] text-moss">· block {h.i + 1}</span>
                </button>
              </li>
            ))}
          </ol>
        </details>
      ) : null}

      {blocks.length ? (
        <ol className="flex flex-col gap-2">
          {blocks.map((block, i) => {
            const type = String(block[typeKey]);
            const kind = byType.get(type);
            const blockPath = [...path, i];
            const key = pathKey(blockPath);
            const errorCount = Object.keys(errors).filter((k) => k === key || k.startsWith(`${key}.`)).length;
            const name = kind?.label ?? `Unknown ${noun} “${type}”`;
            const summary = kind ? kind.summary(block as never) : "";
            const isHeading = Boolean(outline?.(block));
            return (
              <li key={i} id={itemId(i)} className="scroll-mt-28">
                <HeldDetails openWhen={opened.has(i) || errorCount > 0} className="group/block rounded-xl border border-ink/12 bg-white open:border-2 open:border-river">
                  <summary className="flex cursor-pointer list-none items-center gap-3 rounded-xl px-4 py-2.5 select-none hover:bg-fog/50 [&::-webkit-details-marker]:hidden">
                    <ChevronDownIcon className="shrink-0 text-moss transition-transform group-open/block:rotate-180" />
                    <span className="shrink-0 rounded-md bg-fog px-2 py-0.5 text-[0.75rem] font-medium text-river">{name}</span>
                    <span className={`min-w-0 flex-1 truncate text-[0.92rem] ${isHeading ? "font-semibold text-ink" : "text-moss"}`}>{summary || <em>Empty</em>}</span>
                    {errorCount ? <span className="rounded-full bg-alert/10 px-2 py-0.5 text-[0.75rem] font-medium text-alert">{errorCount} to fix</span> : null}
                    {!disabled ? (
                      <span className="flex shrink-0 items-center gap-0.5" onClick={(e) => e.preventDefault()}>
                        <IconButton label={`Move ${noun} ${i + 1} up`} disabled={i === 0} onClick={() => move(i, i - 1)}>
                          <ChevronDownIcon className="rotate-180" />
                        </IconButton>
                        <IconButton label={`Move ${noun} ${i + 1} down`} disabled={i === blocks.length - 1} onClick={() => move(i, i + 1)}>
                          <ChevronDownIcon />
                        </IconButton>
                        <IconButton label={`Remove ${noun} ${i + 1}`} danger onClick={() => void remove(i, kind?.label ?? noun)}>
                          <CrossIcon />
                        </IconButton>
                      </span>
                    ) : null}
                  </summary>
                  <div className="grid gap-5 border-t border-ink/10 p-4 sm:grid-cols-2 sm:p-5">
                    {kind ? <InsideItem value>{kind.fields(blockPath)}</InsideItem> : <p className="text-[0.9rem] text-alert sm:col-span-2">This {noun} can&apos;t be edited here. Remove it or ask for help.</p>}
                    {!disabled ? <AddBlock kinds={kinds} label="Add after this" onAdd={(k) => insert(i + 1, k)} subtle /> : null}
                  </div>
                </HeldDetails>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="rounded-xl border border-dashed border-ink/15 px-4 py-5 text-center text-[0.9rem] text-moss">No {noun}s yet.</p>
      )}

      {!disabled ? <AddBlock kinds={kinds} label="Add at the end" onAdd={(k) => insert(blocks.length, k)} /> : null}
    </div>
  );
}

/** A row of buttons, one per block kind. */
function AddBlock({ kinds, label, onAdd, subtle }: { kinds: readonly BlockKind[]; label: string; onAdd: (kind: BlockKind) => void; subtle?: boolean }) {
  return (
    <div className={`flex flex-wrap items-center gap-2 sm:col-span-2 ${subtle ? "border-t border-dashed border-ink/10 pt-4" : ""}`}>
      <span className="text-[0.82rem] text-moss">{label}:</span>
      {kinds.map((k) => (
        <button key={k.type} type="button" onClick={() => onAdd(k)} className={`${secondaryButton} h-8 gap-1.5 px-3 text-[0.85rem]`}>
          <PlusIcon /> {k.label}
        </button>
      ))}
    </div>
  );
}

const MARKS_HINT = "**bold**, [link text](/page/ or https://…).";

/**
 * A textarea for marked-up text, with Bold and Link buttons that add the marks around
 * the selected words (and keep them selected, or select the address for a link).
 */
function MarkedTextarea({
  id,
  rows,
  value,
  onChange,
  disabled,
  error,
  hint,
}: {
  id: string;
  rows: number;
  value: string;
  onChange: (next: string) => void;
  disabled: boolean;
  error?: string;
  hint: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const wrap = (before: string, after: string, placeholder: string, select: "inner" | "address") => {
    const el = ref.current;
    if (!el) return;
    const { selectionStart: s, selectionEnd: e } = el;
    const inner = value.slice(s, e) || placeholder;
    onChange(value.slice(0, s) + before + inner + after + value.slice(e));
    requestAnimationFrame(() => {
      el.focus();
      if (select === "inner") el.setSelectionRange(s + before.length, s + before.length + inner.length);
      else {
        // after = "](https://)": select "https://" so it can be typed over.
        const start = s + before.length + inner.length + 2;
        el.setSelectionRange(start, start + after.length - 3);
      }
    });
  };
  const button = "h-7 rounded-md border border-ink/15 bg-white px-2.5 text-[0.8rem] text-ink hover:border-ink/35 disabled:opacity-40";
  return (
    <>
      <div className="flex gap-1.5">
        <button type="button" onClick={() => wrap("**", "**", "bold text", "inner")} disabled={disabled} className={`${button} font-bold`} title="Bold: wraps the selected words in **">
          Bold
        </button>
        <button type="button" onClick={() => wrap("[", "](https://)", "link text", "address")} disabled={disabled} className={`${button} underline`} title="Link: turns the selected words into [words](address)">
          Link
        </button>
      </div>
      <textarea
        ref={ref}
        id={id}
        rows={rows}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, error, hint)}
        className={textareaClass(Boolean(error))}
      />
    </>
  );
}

/**
 * Text with bold and links (stored as runs). What was typed is kept while editing, so
 * an unfinished mark ("**bo") isn't fought; the saved runs follow every keystroke.
 */
export function InlineText({ path, label, hint, rows = 4 }: { path: Path; label: string; hint?: string; rows?: number }) {
  const { data, set, errors, disabled } = useEditor();
  const saved = runsToMarkup((getAt(data, path) as Run[] | undefined) ?? []);
  const [text, setText] = useState(saved);
  // Show what was typed unless the saved value changed underneath (e.g. after a reload).
  const shown = runsToMarkup(markupToRuns(text)) === saved ? text : saved;
  const change = (next: string) => {
    setText(next);
    set(path, markupToRuns(next));
  };
  const id = fieldId(path);
  const error = errorWithin(errors, path);
  const fullHint = `${MARKS_HINT}${hint ? ` ${hint}` : ""}`;
  return (
    <FieldShell id={id} label={label} hint={fullHint} error={error} wide>
      <MarkedTextarea id={id} rows={rows} value={shown} onChange={change} disabled={disabled} error={error} hint={fullHint} />
    </FieldShell>
  );
}

/** A list whose items are text with bold and links: one item per line. Empty lines are dropped. */
export function InlineLines({ path, label, hint, rows = 6 }: { path: Path; label: string; hint?: string; rows?: number }) {
  const { data, set, errors, disabled } = useEditor();
  const toItems = (t: string) =>
    t
      .split("\n")
      .map((line) => markupToRuns(line.trim()))
      .filter((runs) => runs.length > 0);
  const saved = ((getAt(data, path) as Run[][] | undefined) ?? []).map((runs) => runsToMarkup(runs)).join("\n");
  const [text, setText] = useState(saved);
  const shown =
    toItems(text)
      .map((r) => runsToMarkup(r))
      .join("\n") === saved
      ? text
      : saved;
  const change = (next: string) => {
    setText(next);
    set(path, toItems(next));
  };
  const id = fieldId(path);
  const error = errorWithin(errors, path);
  const fullHint = `One item per line. ${MARKS_HINT}${hint ? ` ${hint}` : ""}`;
  return (
    <FieldShell id={id} label={label} hint={fullHint} error={error} wide>
      <MarkedTextarea id={id} rows={rows} value={shown} onChange={change} disabled={disabled} error={error} hint={fullHint} />
    </FieldShell>
  );
}

/**
 * A table's header and rows as a grid of boxes (`head: string[]`, `rows: string[][]`
 * at `path`). Columns are added and removed for every row at once.
 */
export function TableGrid({ path, label = "Table" }: { path: Path; label?: string }) {
  const { data, set, errors, disabled } = useEditor();
  const head = (getAt(data, [...path, "head"]) as string[] | undefined) ?? [];
  const rows = (getAt(data, [...path, "rows"]) as string[][] | undefined) ?? [];
  const cols = Math.max(1, head.length, ...rows.map((r) => r.length));
  const pad = (cells: string[], n = cols) => Array.from({ length: n }, (_, i) => cells[i] ?? "");
  const confirm = useConfirm();
  const headingId = useId();
  const error = errorWithin(errors, [...path, "head"]) ?? errorWithin(errors, [...path, "rows"]);

  /**
   * One update for the whole table, worked out from the latest table (so quick clicks
   * in a row all count). `change` gets the header and rows padded to the same width.
   */
  type Grid = { head: string[]; rows: string[][] };
  const update = (change: (grid: Grid) => Grid) =>
    set(path, (current: (Grid & Record<string, unknown>) | undefined) => {
      const h = current?.head ?? [];
      const r = current?.rows ?? [];
      const n = Math.max(1, h.length, ...r.map((row) => row.length));
      return { ...current, ...change({ head: pad(h, n), rows: r.map((row) => pad(row, n)) }) };
    });
  const cell = (r: number, c: number, value: string) =>
    update((g) =>
      r < 0
        ? { head: g.head.map((h, i) => (i === c ? value : h)), rows: g.rows }
        : { head: g.head, rows: g.rows.map((row, i) => (i === r ? row.map((v, j) => (j === c ? value : v)) : row)) },
    );
  const removeColumn = async (c: number) => {
    if (cols <= 1) return;
    if (!(await confirm({ title: `Remove column ${c + 1}?`, text: "Its header and every cell in it go when you save.", confirmLabel: "Remove", danger: true }))) return;
    update((g) => ({ head: g.head.filter((_, i) => i !== c), rows: g.rows.map((row) => row.filter((_, i) => i !== c)) }));
  };
  const removeRow = (r: number) => update((g) => ({ head: g.head, rows: g.rows.filter((_, i) => i !== r) }));

  const box = "h-9 w-full min-w-28 rounded-lg border border-ink/15 bg-white px-2.5 text-[0.88rem] focus:border-river focus:outline-none disabled:bg-fog/50";
  return (
    <div role="group" aria-labelledby={headingId} className="flex flex-col gap-2 sm:col-span-2">
      <p id={headingId} className={labelClass}>
        {label} <span className="font-normal text-moss">({cols} columns, {rows.length} rows)</span>
      </p>
      <div className="overflow-x-auto rounded-xl border border-ink/10 bg-fog/30 p-2">
        <table className="w-full border-separate border-spacing-1">
          <thead>
            <tr>
              {pad(head).map((h, c) => (
                <th key={c} className="text-left align-top font-normal">
                  <div className="flex items-center gap-0.5">
                    <input id={c === 0 ? fieldId(path) : undefined} aria-label={`Header, column ${c + 1}`} value={h} disabled={disabled} onChange={(e) => cell(-1, c, e.target.value)} className={`${box} font-semibold`} />
                    {!disabled && cols > 1 ? (
                      <IconButton label={`Remove column ${c + 1}`} danger onClick={() => void removeColumn(c)}>
                        <CrossIcon />
                      </IconButton>
                    ) : null}
                  </div>
                </th>
              ))}
              <th aria-hidden="true" className="w-8" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <tr key={r}>
                {pad(row).map((v, c) => (
                  <td key={c}>
                    <input aria-label={`Row ${r + 1}, column ${c + 1}`} value={v} disabled={disabled} onChange={(e) => cell(r, c, e.target.value)} className={box} />
                  </td>
                ))}
                <td className="w-8">
                  {!disabled ? (
                    <IconButton label={`Remove row ${r + 1}`} danger onClick={() => removeRow(r)}>
                      <CrossIcon />
                    </IconButton>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {error ? <p className="text-[0.85rem] text-alert">{error}</p> : <p className="text-[0.82rem] text-moss">The first row is the header.</p>}
      {!disabled ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => update((g) => ({ head: g.head, rows: [...g.rows, pad([], g.head.length)] }))} className={`${secondaryButton} h-8 gap-1.5 px-3 text-[0.85rem]`}>
            <PlusIcon /> Row
          </button>
          <button type="button" onClick={() => update((g) => ({ head: [...g.head, ""], rows: g.rows.map((row) => [...row, ""]) }))} className={`${secondaryButton} h-8 gap-1.5 px-3 text-[0.85rem]`}>
            <PlusIcon /> Column
          </button>
        </div>
      ) : null}
    </div>
  );
}
