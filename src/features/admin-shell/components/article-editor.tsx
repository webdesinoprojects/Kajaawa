"use client";

/**
 * A page's article as sections (client request, 29 Dec 2026; every heading and paragraph was its
 * own box before): each heading opens to its text, photos, tables and the rest of what is under
 * it. Sub-headings sit indented under their main heading and move with it.
 *
 * The blocks are saved as before, one flat list at `path`; the sections are only how the form
 * shows them (article-sections.ts). Text is written in RichText; every other kind of block has its
 * own fields (`BlockKind`). Errors ("blocks.12.items.0.question") open their section.
 */
import { useId, useRef, useState } from "react";
import { ChevronDownIcon, CrossIcon, PlusIcon } from "@/ui/icons";
import { endOfSubs, moveRange, moveTarget, rowHint, sectionsOf, type ArticleBlock, type Part, type Section } from "../article-sections";
import type { TextBlock } from "../article-text";
import { AddSectionLine } from "./add-section-line";
import { useConfirm } from "./confirm-dialog";
import { FieldShell, fieldId, getAt, IconButton, InsideItem, pathKey, PhotoThumb, Text, useEditor, type Path } from "./form-kit";
import { RichText } from "./rich-text";
import { inputClass, labelClass, secondaryButton } from "./ui";

/** One kind of block besides headings and text: a table, a photo, FAQs… */
export type BlockKind = {
  /** The block's `type` value, e.g. "image". */
  type: string;
  /** What the editor calls it, e.g. "Photo". */
  label: string;
  /** A new, empty block of this kind. */
  make: () => object;
  /** One line about a block, beside its name. */
  summary: (block: never) => string;
  /** The block's fields; `path` is the block's own path. */
  fields: (path: Path) => React.ReactNode;
  /** Has no "Add" button: only blocks saved before can still be edited or removed. */
  noAdd?: boolean;
};

/** The added sections an article can have between its headings (client request, 30 Dec 2026): sections/added-sections-editor.tsx. */
export type BetweenKind = { make: () => ArticleBlock; title: (block: ArticleBlock) => string; summary: (block: ArticleBlock) => string; fields: (path: Path, block: ArticleBlock) => React.ReactNode; max: number };

/** The heading sizes, in words (client request, 29 Dec 2026). The page's title is its only h1. */
const SIZES = [
  { level: 2, label: "Main heading" },
  { level: 3, label: "Sub-heading" },
  { level: 4, label: "Small heading" },
] as const;

const small = `${secondaryButton} h-8 gap-1.5 px-3 text-[0.85rem]`;

/** Short text for one line: the first words, cut to fit. */
export function shorten(text: string, max = 90): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

export function ArticleEditor({ path, hint, kinds, between }: { path: Path; hint: string; kinds: readonly BlockKind[]; between?: BetweenKind }) {
  const { data, set, errors, disabled } = useEditor();
  const confirm = useConfirm();
  const titleId = useId();
  const blocks = (getAt(data, path) as ArticleBlock[] | undefined) ?? [];
  const sections = sectionsOf(blocks);
  const key = pathKey(path);
  const numberOf = (errorKey: string) => (errorKey.startsWith(`${key}.`) ? Number(errorKey.slice(key.length + 1).split(".")[0]) : -1);
  const wrong = Object.keys(errors).map(numberOf).filter((n) => n >= 0);
  const errorsIn = (s: Section) => wrong.filter((n) => n >= s.start && n < s.end).length;

  // Which sections are open, by their place in the list.
  const [open, setOpen] = useState<boolean[]>([]);
  // A section with something to fix opens, and stays open once it is fixed.
  const [seen, setSeen] = useState(errors);
  if (seen !== errors) {
    setSeen(errors);
    if (wrong.length) setOpen(sections.map((s, i) => Boolean(open[i]) || errorsIn(s) > 0));
  }
  const flags = () => sections.map((_, i) => Boolean(open[i]));
  const list = useRef<HTMLOListElement>(null);

  // Each change works on the latest blocks, so quick clicks in a row all count.
  const update = (change: (blocks: ArticleBlock[]) => ArticleBlock[]) => set(path, (current: ArticleBlock[] | undefined) => change([...(current ?? [])]));

  /** A new section in front of section number `at`, open, ready to type its heading. */
  const add = (at: number, level: number) => {
    const position = sections[at]?.start ?? blocks.length;
    update((b) => [...b.slice(0, position), { type: "heading", level, text: "" }, { type: "p", content: [] }, ...b.slice(position)]);
    show(at);
  };
  /** Opens the section just put in as number `at`, with the cursor in its first box. */
  const show = (at: number) => {
    const next = flags();
    next.splice(at, 0, true);
    setOpen(next);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const item = list.current?.children[at];
        item?.scrollIntoView({ block: "nearest" });
        item?.querySelector<HTMLElement>("input")?.focus({ preventScroll: true });
      }),
    );
  };
  /** An added section in front of section number `at`, open, ready to type its heading. */
  const addBetween = (at: number) => {
    const position = sections[at]?.start ?? blocks.length;
    update((b) => [...b.slice(0, position), between!.make(), ...b.slice(position)]);
    show(at);
  };
  const isFull = between && blocks.filter((b) => b.type === "added").length >= between.max ? `At most ${between.max} added sections in the article` : undefined;
  const nameOf = (s: Section) => (s.added ? between?.title(blocks[s.start]!) || "New section" : s.heading < 0 ? (s.level ? "Text" : "Text before the first heading") : shorten(String(blocks[s.heading]!.text ?? "")) || "New section");
  const move = (at: number, direction: "up" | "down") => {
    const to = moveTarget(sections, at, direction);
    if (to === null) return;
    const end = endOfSubs(sections, at);
    update((b) => moveRange(b, sections[at]!.start, sections[end - 1]!.end, sections[to]?.start ?? b.length));
    setOpen(moveRange(flags(), at, end, to));
  };
  const remove = async (at: number) => {
    const s = sections[at]!;
    const end = endOfSubs(sections, at);
    const subs = end - at - 1;
    const name = s.added ? `“${shorten(nameOf(s), 60)}”` : s.heading < 0 ? "this text" : `“${shorten(String(blocks[s.heading]!.text ?? ""), 60) || "this section"}”`;
    const yes = await confirm({
      title: `Remove ${name}?`,
      text: `Everything in it goes${subs ? `, and its ${subs === 1 ? "sub-section" : `${subs} sub-sections`} too` : ""}, when you save. Until then you can leave without saving to undo it.`,
      confirmLabel: "Remove",
      danger: true,
    });
    if (!yes) return;
    update((b) => [...b.slice(0, s.start), ...b.slice(sections[end - 1]!.end)]);
    setOpen(flags().filter((_, i) => i < at || i >= end));
  };

  return (
    <div id={fieldId(path)} tabIndex={-1} role="group" aria-labelledby={titleId} className="flex min-w-0 flex-col gap-3 sm:col-span-2">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div>
          <p id={titleId} className={labelClass}>
            Sections <span className="font-normal text-moss">({sections.length})</span>
          </p>
          <p className="text-[0.82rem] text-moss">{hint}</p>
        </div>
        {open.some(Boolean) ? (
          <button type="button" onClick={() => setOpen([])} className="text-[0.85rem] font-medium text-river underline underline-offset-4">
            Close all
          </button>
        ) : null}
      </div>
      {errors[key] ? <p className="text-[0.85rem] text-alert">{errors[key]}</p> : null}

      {sections.length ? (
        <ol ref={list} className="flex flex-col gap-2">
          {sections.map((s, i) => {
            const isOpen = Boolean(open[i]);
            const title = nameOf(s);
            const bad = errorsIn(s);
            // A row without a heading doesn't say what is in it: its photo and first words do, until it is open.
            const inside = s.heading < 0 && !s.added && !isOpen ? rowHint(blocks, s) : {};
            const panel = `${titleId}-${i}`;
            return (
              <li key={i} style={{ marginLeft: `${s.depth * 1.5}rem` }} className="flex scroll-mt-36 flex-col gap-2">
                {/* Not before the first: that gap is above the whole article. */}
                {between && !disabled && i > 0 && s.depth === 0 ? <AddSectionLine quiet full={isFull} onAdd={() => addBetween(i)} /> : null}
                <div className={`rounded-xl bg-white ${isOpen ? "border-2 border-river" : "border border-ink/12"}`}>
                <div className="flex items-center gap-1 pr-2">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panel}
                    onClick={() => setOpen(flags().map((f, j) => (j === i ? !f : f)))}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl px-4 py-3 text-left hover:bg-fog/50"
                  >
                    <ChevronDownIcon className={`shrink-0 text-moss transition-transform ${isOpen ? "rotate-180" : ""}`} />
                    {inside.photo ? (
                      <span className="block h-12 w-16 shrink-0 overflow-hidden rounded-lg bg-fog">
                        <PhotoThumb key={inside.photo} src={inside.photo} />
                      </span>
                    ) : null}
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className={`truncate ${s.level === 2 ? "font-semibold" : s.level ? "text-[0.95rem] font-medium" : "text-[0.95rem] text-moss"}`}>{title}</span>
                      {inside.photoText ? <span className="truncate text-[0.95rem] font-medium">{shorten(inside.photoText)}</span> : null}
                      {inside.opening ? <span className="truncate text-[0.85rem] text-moss">{shorten(inside.opening)}</span> : null}
                      <span className="truncate text-[0.8rem] text-moss">{s.added ? between?.summary(blocks[s.start]!) : contents(s.parts, blocks, kinds)}</span>
                    </span>
                    {bad ? <span className="shrink-0 rounded-full bg-alert/10 px-2 py-0.5 text-[0.75rem] font-medium text-alert">{bad} to fix</span> : null}
                  </button>
                  {!disabled ? (
                    <>
                      {s.heading >= 0 || s.added ? (
                        <>
                          <IconButton label={`Move “${title}” up`} disabled={moveTarget(sections, i, "up") === null} onClick={() => move(i, "up")}>
                            <ChevronDownIcon className="rotate-180" />
                          </IconButton>
                          <IconButton label={`Move “${title}” down`} disabled={moveTarget(sections, i, "down") === null} onClick={() => move(i, "down")}>
                            <ChevronDownIcon />
                          </IconButton>
                        </>
                      ) : null}
                      <IconButton label={`Remove “${title}”`} danger onClick={() => void remove(i)}>
                        <CrossIcon />
                      </IconButton>
                    </>
                  ) : null}
                </div>
                {/* Only an open section has its fields in the page: a long article has over a hundred writing boxes. */}
                {isOpen ? (
                  <div id={panel} className="grid gap-5 border-t border-ink/10 p-4 sm:grid-cols-2 sm:p-5">
                    <InsideItem value>
                      {s.heading >= 0 ? (
                        <>
                          <Text path={[...path, s.heading, "text"]} label="Heading" />
                          <SizeSelect path={[...path, s.heading, "level"]} />
                        </>
                      ) : null}
                      {s.added ? between?.fields([...path, s.start], blocks[s.start]!) : <Parts path={path} section={s} blocks={blocks} kinds={kinds} update={update} />}
                    </InsideItem>
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-dashed border-ink/15 pt-4 text-[0.88rem] font-medium sm:col-span-2">
                      {!disabled && s.heading >= 0 ? (
                        <>
                          {s.level < 4 ? (
                            <button type="button" onClick={() => add(endOfSubs(sections, i), s.level + 1)} className="text-river underline underline-offset-4">
                              Add {s.level === 2 ? "sub-section" : "small section"} under this
                            </button>
                          ) : null}
                          <button type="button" onClick={() => add(endOfSubs(sections, i), s.level)} className="text-river underline underline-offset-4">
                            Add section after this
                          </button>
                        </>
                      ) : null}
                      <button type="button" onClick={() => setOpen(flags().map((f, j) => (j === i ? false : f)))} className="ml-auto text-river underline underline-offset-4">
                        Close
                      </button>
                    </div>
                  </div>
                ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="rounded-xl border border-dashed border-ink/15 px-4 py-5 text-center text-[0.9rem] text-moss">Nothing here yet.</p>
      )}

      {!disabled ? (
        <button type="button" onClick={() => add(sections.length, 2)} className={`${secondaryButton} h-10 gap-1.5 self-start px-4 text-[0.9rem]`}>
          <PlusIcon /> {between ? "Add heading and text" : "Add section"}
        </button>
      ) : null}
    </div>
  );
}

/** "Text · 2 photos · Table": what a closed section holds. */
function contents(parts: readonly Part[], blocks: readonly ArticleBlock[], kinds: readonly BlockKind[]): string {
  const counts = new Map<string, number>();
  for (const p of parts) {
    const name = p.text ? "Text" : (kinds.find((k) => k.type === blocks[p.start]!.type)?.label ?? "Other");
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].map(([name, n]) => (n > 1 && name !== "Text" ? `${name} ×${n}` : name)).join(" · ") || "Only the heading";
}

/** What is under one heading: its text and other blocks, in page order, and the buttons to add more. */
function Parts({ path, section, blocks, kinds, update }: { path: Path; section: Section; blocks: ArticleBlock[]; kinds: readonly BlockKind[]; update: (change: (b: ArticleBlock[]) => ArticleBlock[]) => void }) {
  const { errors, disabled } = useEditor();
  const confirm = useConfirm();
  const { parts } = section;
  const key = pathKey(path);

  const insert = (block: object) => update((b) => [...b.slice(0, section.end), block as ArticleBlock, ...b.slice(section.end)]);
  const remove = async (p: Part, name: string) => {
    if (!(await confirm({ title: `Remove this ${name.toLowerCase()}?`, text: "It goes when you save. Until then you can leave without saving to undo it.", confirmLabel: "Remove", danger: true }))) return;
    update((b) => [...b.slice(0, p.start), ...b.slice(p.end)]);
  };

  return (
    <>
      {parts.map((p, i) => {
        const kind = p.text ? null : kinds.find((k) => k.type === blocks[p.start]!.type);
        const name = p.text ? "Text" : (kind?.label ?? `Unknown part “${blocks[p.start]!.type}”`);
        const tools = !disabled ? (
          <span className="flex shrink-0 items-center gap-0.5">
            {parts.length > 1 ? (
              <>
                <IconButton label={`Move ${name.toLowerCase()} up`} disabled={i === 0} onClick={() => update((b) => moveRange(b, p.start, p.end, parts[i - 1]!.start))}>
                  <ChevronDownIcon className="rotate-180" />
                </IconButton>
                <IconButton label={`Move ${name.toLowerCase()} down`} disabled={i === parts.length - 1} onClick={() => update((b) => moveRange(b, p.start, p.end, parts[i + 1]!.end))}>
                  <ChevronDownIcon />
                </IconButton>
              </>
            ) : null}
            <IconButton label={`Remove ${name.toLowerCase()}`} danger onClick={() => void remove(p, name)}>
              <CrossIcon />
            </IconButton>
          </span>
        ) : null;

        if (p.text) {
          const error = Object.entries(errors).find(([k]) => k.startsWith(`${key}.`) && Number(k.slice(key.length + 1).split(".")[0]) >= p.start && Number(k.slice(key.length + 1).split(".")[0]) < p.end)?.[1];
          return (
            <div key={`text-${i}`} className="relative sm:col-span-2">
              {parts.length > 1 ? <div className="absolute -top-1.5 right-0">{tools}</div> : null}
              <RichText
                id={fieldId([...path, p.start])}
                label="Text"
                blocks={blocks.slice(p.start, p.end) as TextBlock[]}
                error={error}
                onChange={(next) => update((b) => [...b.slice(0, p.start), ...(next as ArticleBlock[]), ...b.slice(p.end)])}
              />
            </div>
          );
        }
        return (
          <div key={`${blocks[p.start]!.type}-${i}`} id={fieldId([...path, p.start])} tabIndex={-1} className="rounded-xl border border-ink/12 bg-fog/30 sm:col-span-2">
            <div className="flex items-center justify-between gap-3 border-b border-ink/10 px-4 py-1.5">
              <p className="min-w-0 truncate text-[0.9rem]">
                <span className="font-medium">{name}</span>
                {kind ? <span className="text-moss"> {shorten(kind.summary(blocks[p.start] as never), 60)}</span> : null}
              </p>
              {tools}
            </div>
            <div className="grid gap-5 p-4 sm:grid-cols-2">{kind ? kind.fields([...path, p.start]) : <p className="text-[0.9rem] text-alert sm:col-span-2">This can&apos;t be edited here. Remove it or ask for help.</p>}</div>
          </div>
        );
      })}
      {!disabled ? (
        <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
          <span className="text-[0.82rem] text-moss">Add to this section:</span>
          {!parts.at(-1)?.text ? (
            <button type="button" onClick={() => insert({ type: "p", content: [] })} className={small}>
              <PlusIcon /> Text
            </button>
          ) : null}
          {kinds
            .filter((k) => !k.noAdd)
            .map((k) => (
              <button key={k.type} type="button" onClick={() => insert(k.make())} className={small}>
                <PlusIcon /> {k.label}
              </button>
            ))}
        </div>
      ) : null}
    </>
  );
}

/** Main heading, sub-heading or small heading: a number in the data, so not form-kit's text Select. */
function SizeSelect({ path }: { path: Path }) {
  const { data, set, errors, disabled } = useEditor();
  const id = fieldId(path);
  const error = errors[pathKey(path)];
  return (
    <FieldShell id={id} label="Size" error={error}>
      <select id={id} value={Number(getAt(data, path) ?? 2)} disabled={disabled} onChange={(e) => set(path, Number(e.target.value))} className={`${inputClass(Boolean(error))} appearance-auto`}>
        {SIZES.map((s) => (
          <option key={s.level} value={s.level}>
            {s.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}
