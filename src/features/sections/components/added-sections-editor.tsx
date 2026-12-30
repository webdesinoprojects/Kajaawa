"use client";

/**
 * "+ Add section here" between the sections of a page's form, and the added sections themselves
 * (client request, 30 Dec 2026, like WordPress). A section holds cards for any pages, found by
 * search, or text with a photo. The form of each page passes its gaps (`slots`) and puts one
 * AddedGap after each of its sections. Needs LinkPagesProvider.
 */
import { useState } from "react";
import { insertAdded, moveAdded, placeAdded, type Slots } from "@/content/sections/placement";
import { MAX_ADDED_CARDS, MAX_ADDED_SECTIONS, type AddedContent, type AddedSection } from "@/content/sections/schema";
import { useConfirm } from "@/features/admin-shell/components/confirm-dialog";
import type { BetweenKind } from "@/features/admin-shell/components/article-editor";
import { AddSectionLine } from "@/features/admin-shell/components/add-section-line";
import { EditorSectionCard, EditorSubsection, useOnOtherTab, type EditorSection, type SectionGaps } from "@/features/admin-shell/components/content-editor";
import type { TextBlock } from "@/features/admin-shell/article-text";
import { fieldId, getAt, IconButton, ImageFields, Optional, pathKey, Select, Text, Toggle, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { RichText } from "@/features/admin-shell/components/rich-text";
import { labelClass, secondaryButton } from "@/features/admin-shell/components/ui";
import { PageLinkPicker, PageSearchBox, useLinkPages } from "@/features/links/components/page-link-picker";
import { ChevronDownIcon, CrossIcon } from "@/ui/icons";

/** The saved list, at the top of the page's data; a record with several pages (a destination) has one in each. */
const ADDED: Path = ["added"];
/** The form section an added one is: "added-0", "toursPage-added-0". */
const sectionId = (path: Path, index: number) => `${path.join("-")}-${index}`;
const listAt = (data: unknown, path: Path) => (getAt(data, path) as AddedSection[] | undefined) ?? [];

/** The menu entries of the sections in one gap, for the form's `sections`. */
export function addedEntries(added: readonly AddedSection[] | undefined, slots: Slots, slot: string, tab?: string, path: Path = ADDED): EditorSection[] {
  return (placeAdded(added ?? [], slots).get(slot) ?? []).map(({ section, index }) => ({ id: sectionId(path, index), title: section.title || "New section", roots: [pathKey([...path, index])], ...(tab && { tab }) }));
}

/** A form's fixed sections with the added ones after the section each gap follows (`gaps`: gap → section id, by default its own name). */
export function withAdded(sections: readonly EditorSection[], added: readonly AddedSection[] | undefined, slots: Slots, gaps: Record<string, string> = {}): EditorSection[] {
  return sections.flatMap((s) => [s, ...slots.order.filter((slot) => (gaps[slot] ?? slot) === s.id).flatMap((slot) => addedEntries(added, slots, slot, s.tab))]);
}

/** Where each added section is on the page, for the live preview. */
const targetsOf = (path: Path): Record<string, string> => Object.fromEntries(Array.from({ length: MAX_ADDED_SECTIONS }, (_, i) => [sectionId(path, i), `[data-added="${i}"]`]));
export const ADDED_TARGETS = targetsOf(ADDED);

/** Words for the fields, for the form's error list. */
export const ADDED_NAMES: Record<string, string> = { added: "Added section", cards: "Card" };

/** One list of added sections in a form: where it is saved and its gaps. A gap follows the form section of its own name, or the one in `follows`. */
export type GapList = { path: Path; slots: Slots; follows?: Record<string, string>; /** Said on the line, where the place isn't clear. */ notes?: Record<string, string> };

/** For ContentEditor's `gaps`: a line to add a section after each of the form's sections that a gap follows. */
export function makeGaps(lists: readonly GapList[]): SectionGaps {
  const after = (l: GapList, id: string) => l.slots.order.filter((slot) => (l.follows?.[slot] ?? slot) === id);
  return {
    after: (id) => lists.flatMap((l) => after(l, id).map((slot) => <AddedGap key={`${pathKey(l.path)}:${slot}`} path={l.path} slots={l.slots} slot={slot} near={id} note={l.notes?.[slot]} />)),
    sections: (own, data) => own.flatMap((s) => [s, ...lists.flatMap((l) => after(l, s.id).flatMap((slot) => addedEntries(listAt(data, l.path), l.slots, slot, s.tab, l.path)))]),
    names: ADDED_NAMES,
    targets: Object.assign({}, ...lists.map((l) => targetsOf(l.path))) as Record<string, string>,
  };
}

/** One gap: a line to add a section, then each section in it with a line after it. `note`: which gap it is, where that isn't clear. */
export function AddedGap({ path = ADDED, slots, slot, note, near, hidden = false, box = false }: { /** Where the list is saved. */ path?: Path; /** Inside a section of the form (a theme page): framed parts instead of sections of their own. */ box?: boolean; slots: Slots; slot: string; note?: string; /** A form with tabs: a section of the tab this gap is on. */ near?: string; /** No line to add here (the part before it is switched off); sections already here still show. */ hidden?: boolean }) {
  const { data } = useEditor();
  const added = listAt(data, path);
  const placed = placeAdded(added, slots).get(slot) ?? [];
  const line = (at: number) => (hidden ? null : <AddLine path={path} slots={slots} slot={slot} at={at} note={note} near={near} />);
  return (
    <>
      {line(0)}
      {placed.map(({ section, index }, i) => (
        <div key={section.id} className="contents">
          <AddedCard path={path} slots={slots} section={section} index={index} box={box} />
          {line(i + 1)}
        </div>
      ))}
    </>
  );
}

function AddLine({ path, slots, slot, at, note, near }: { path: Path; slots: Slots; slot: string; at: number; note?: string; near?: string }) {
  const { data, set, disabled } = useEditor();
  const otherTab = useOnOtherTab(near);
  const added = listAt(data, path);
  if (disabled || otherTab) return null;
  const full = added.length >= MAX_ADDED_SECTIONS;
  const add = () => {
    const section: AddedSection = { ...blank(), after: slot };
    const next = insertAdded(added, slots, slot, at, section);
    set(path, next);
    const heading = fieldId([...path, next.findIndex((s) => s.id === section.id), "title"]);
    // Once it is drawn: ready to type its heading.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const box = document.getElementById(heading);
        box?.closest("section, [data-added-form]")?.scrollIntoView({ block: "nearest" });
        box?.focus({ preventScroll: true });
      }),
    );
  };
  return (
    <div className="sm:col-span-2">
      <AddSectionLine onAdd={add} full={full ? `At most ${MAX_ADDED_SECTIONS} added sections here on a page` : undefined} note={note} />
    </div>
  );
}

function AddedCard({ path: list, slots, section, index, box }: { path: Path; slots: Slots; section: AddedSection; index: number; box: boolean }) {
  const { data, set, disabled } = useEditor();
  const confirm = useConfirm();
  const path: Path = [...list, index];
  const added = listAt(data, list);
  const up = moveAdded(added, slots, section.id, -1);
  const down = moveAdded(added, slots, section.id, 1);
  const move = (next: AddedSection[]) => {
    set(list, next);
    const id = sectionId(list, next.findIndex((s) => s.id === section.id));
    requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "center" })));
  };
  const remove = async () => {
    const yes = await confirm({ title: `Remove “${section.title || "this section"}”?`, text: "It leaves the page when you save. To keep it for later, switch off “Show on the website” instead.", confirmLabel: "Remove section", cancelLabel: "Keep it", danger: true });
    if (yes) set(list, (all: AddedSection[]) => all.filter((s) => s.id !== section.id));
  };
  const small = `${secondaryButton} h-9 px-4 text-[0.85rem]`;
  const id = sectionId(list, index);
  const title = section.title || "New section";
  const text = section.show ? "Added here. It shows on the website in this same place." : "Hidden: kept here, not on the website.";
  const content = (
    <>
      <AddedFields path={path} section={section} />
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button type="button" className={small} disabled={disabled || !up} onClick={() => up && move(up)}>
          ↑ Move up
        </button>
        <button type="button" className={small} disabled={disabled || !down} onClick={() => down && move(down)}>
          ↓ Move down
        </button>
        <button type="button" className={`${small} text-alert`} disabled={disabled} onClick={() => void remove()}>
          Remove section
        </button>
      </div>
    </>
  );
  return (
    <div data-added-form="" className={box ? "sm:col-span-2" : "contents"}>
      {box ? (
        <div id={id} className="scroll-mt-40">
          <EditorSubsection title={title} text={text}>
            {content}
          </EditorSubsection>
        </div>
      ) : (
        <EditorSectionCard id={id} title={title} text={text}>
          {content}
        </EditorSectionCard>
      )}
    </div>
  );
}

/** What a section holds: its heading, cards or text, and whether it shows. */
function AddedFields({ path, section }: { path: Path; section: AddedContent }) {
  const { set } = useEditor();
  return (
    <>
      <Text path={[...path, "title"]} label="Heading" wide maxLength={120} placeholder="Explore Meghalaya" />
      <Select
        path={[...path, "kind"]}
        label="What it shows"
        wide
        options={[
          { value: "cards", label: "Cards: tours, cabs, destinations, any page" },
          { value: "text", label: "Text, with a photo and a button if you like" },
        ]}
      />
      {section.kind === "text" ? (
        <>
          <div className="sm:col-span-2">
            <RichText id={fieldId([...path, "text"])} label="Text" blocks={section.text as TextBlock[]} onChange={(next) => set([...path, "text"], next)} />
          </div>
          <Optional path={[...path, "photo"]} label="Add a photo" make={() => ({ src: "", alt: "" })}>
            <ImageFields path={[...path, "photo"]} />
          </Optional>
          <Optional path={[...path, "button"]} label="Add a button" make={() => ({ label: "", href: "" })}>
            <Text path={[...path, "button", "label"]} label="Button text" maxLength={40} placeholder="See all tours" />
            <PageLinkPicker path={[...path, "button", "href"]} label="Opens" />
          </Optional>
        </>
      ) : (
        <Cards path={[...path, "cards"]} />
      )}
      <Toggle path={[...path, "show"]} label="Show on the website" fallback />
    </>
  );
}

const blank = (): AddedContent => ({ id: `s-${crypto.randomUUID().slice(0, 8)}`, show: true, kind: "cards", title: "", cards: [], text: [] });

/** For ArticleEditor: added sections between an article's headings. */
export const ADDED_BETWEEN: BetweenKind = {
  make: () => ({ type: "added", ...blank() }),
  title: (b) => (b as unknown as AddedContent).title,
  summary: (b) => {
    const s = b as unknown as AddedContent;
    return `Added section · ${s.kind === "text" ? "text" : `${s.cards.length} ${s.cards.length === 1 ? "card" : "cards"}`}${s.show ? "" : " · hidden"}`;
  },
  fields: (path, b) => {
    const s = b as unknown as AddedContent;
    return <AddedFields key={s.id} path={path} section={s} />;
  },
  max: MAX_ADDED_SECTIONS,
};

/** The pages picked, in order (drag, or the arrows), and the search over every page of the site. */
function Cards({ path }: { path: Path }) {
  const { data, set, errors, disabled } = useEditor();
  const pages = useLinkPages();
  const cards = (getAt(data, path) as string[] | undefined) ?? [];
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const key = pathKey(path);
  const error = errors[key] ?? Object.entries(errors).find(([k]) => k.startsWith(`${key}.`))?.[1];
  const update = (change: (list: string[]) => string[]) => set(path, (now: string[] | undefined) => change(now ?? []));
  const move = (from: number, to: number) =>
    update((list) => {
      if (to < 0 || to >= list.length || from === to) return list;
      const next = [...list];
      next.splice(to, 0, ...next.splice(from, 1));
      return next;
    });
  const full = cards.length >= MAX_ADDED_CARDS;
  const missing = cards.some((href) => !pages.some((p) => p.href === href));
  return (
    <div role="group" aria-label="Cards" className="flex min-w-0 flex-col gap-3 sm:col-span-2">
      <div>
        <p className={labelClass}>
          Cards <span className="font-normal text-moss">({cards.length})</span>
        </p>
        <p className="text-[0.82rem] text-moss">Each card shows its page&apos;s own title, photo and price.{cards.length > 1 ? " Drag a card, or use its arrows, to change the order." : cards.length ? "" : " With no cards, the section isn't shown."}</p>
        {error ? (
          <p id={fieldId(path)} tabIndex={-1} className="mt-1 text-[0.85rem] text-alert">
            {error}
          </p>
        ) : null}
      </div>
      {cards.length ? (
        <ol className="flex flex-col gap-1.5">
          {cards.map((href, i) => {
            const page = pages.find((p) => p.href === href);
            const name = page?.title ?? href;
            return (
              <li
                key={href}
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
                className={`flex items-center gap-3 rounded-xl border px-3 py-1.5 ${!page ? "border-alert/50 bg-alert/5" : dragFrom !== null && dragOver === i && dragFrom !== i ? "border-river bg-white" : "border-ink/12 bg-white"} ${dragFrom === i ? "opacity-50" : ""} ${disabled ? "" : "cursor-grab active:cursor-grabbing"}`}
              >
                <span className="w-5 shrink-0 font-mono text-[0.78rem] text-moss tabular-nums">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className={`line-clamp-2 text-[0.93rem] leading-snug ${page ? "font-medium" : "text-alert"}`}>{name}</span>
                  {!page ? <span className="block text-[0.78rem] text-alert">Not on the site now, so its card is hidden.</span> : null}
                </span>
                {page ? <span className="shrink-0 rounded-full bg-ink/8 px-2 py-0.5 text-[0.75rem] font-medium text-moss">{page.type}</span> : null}
                {!disabled ? (
                  <span className="flex shrink-0 items-center">
                    <IconButton label={`Move “${name}” up`} disabled={i === 0} onClick={() => move(i, i - 1)}>
                      <ChevronDownIcon className="rotate-180" />
                    </IconButton>
                    <IconButton label={`Move “${name}” down`} disabled={i === cards.length - 1} onClick={() => move(i, i + 1)}>
                      <ChevronDownIcon />
                    </IconButton>
                    <IconButton label={`Remove “${name}”`} danger onClick={() => update((list) => list.filter((h) => h !== href))}>
                      <CrossIcon />
                    </IconButton>
                  </span>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : null}
      {missing ? <p className="text-[0.82rem] text-moss">A red card comes back by itself when its page is published again.</p> : null}
      {disabled ? null : (
        <div className="flex flex-col gap-1.5 rounded-xl border border-ink/10 bg-fog/40 p-4">
          <p className={labelClass}>Add cards</p>
          <PageSearchBox
            id={`${key.replace(/\./g, "-")}-add`}
            label="Find a page to add as a card"
            pages={pages}
            placeholder="Find any tour, cab, destination, package…"
            chosen={cards}
            keepOpen
            onPick={(page) => update((list) => (list.includes(page.href) ? list.filter((h) => h !== page.href) : list.length >= MAX_ADDED_CARDS ? list : [...list, page.href]))}
          />
          <p className="text-[0.82rem] text-moss">{full ? `That's the most a section can have (${MAX_ADDED_CARDS}).` : "Click a page to add it; click it again to take it off."}</p>
        </div>
      )}
    </div>
  );
}
