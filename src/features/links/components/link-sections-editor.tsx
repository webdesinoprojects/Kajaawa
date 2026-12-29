"use client";

/**
 * The Links section of a page's form (client request, 29 Dec 2026: adding links was hard). Each
 * section is a heading and its links: search for a page and click it to add it, click a link to
 * rename it or change its page, drag (or use its arrows) to reorder. Needs LinkPagesProvider.
 */
import { useRef, useState } from "react";
import type { LinkItem, LinkSection } from "@/content/links/link-sections";
import { getAt, IconButton, List, pathKey, Text, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { labelClass } from "@/features/admin-shell/components/ui";
import { ArrowLeftIcon, ArrowRightIcon, CrossIcon } from "@/ui/icons";
import { liveAddressOf } from "../live-address";
import { PageLinkPicker, PageSearchBox, useLinkPages } from "./page-link-picker";

export function LinkSectionsEditor({ path }: { path: Path }) {
  return (
    <List<LinkSection>
      path={path}
      label="Link sections, in page order"
      hint="They show at the end of the page, each as a heading with its links. Use a section's arrows to move it."
      make={() => ({ title: "", links: [] })}
      addLabel="Add link section"
      max={30}
      title={(s) => `${s.title || "New section"} (${s.links.length} ${s.links.length === 1 ? "link" : "links"})`}
    >
      {(p) => (
        <>
          <Text path={[...p, "title"]} label="Heading" wide maxLength={200} placeholder="Our Cab Services" />
          <SectionLinks path={[...p, "links"]} />
        </>
      )}
    </List>
  );
}

function SectionLinks({ path }: { path: Path }) {
  const { data, set, errors, disabled } = useEditor();
  const pages = useLinkPages();
  const links = (getAt(data, path) as LinkItem[] | undefined) ?? [];
  const [open, setOpen] = useState<number | null>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const list = useRef<HTMLOListElement>(null);
  // The click that ends a drag must not open the link.
  const justDragged = useRef(false);
  const live = new Set(pages.map((p) => p.href));
  const key = pathKey(path);
  const errorAt = (i: number) => Object.keys(errors).some((k) => k.startsWith(`${key}.${i}.`));
  /** Opens a page of this site that isn't live: the website hides it. */
  const isHidden = (l: LinkItem) => {
    const address = liveAddressOf(l.href);
    return address !== null && !live.has(address);
  };

  const reorder = (from: number, to: number) =>
    set(path, (current: LinkItem[] | undefined) => {
      const next = [...(current ?? [])];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item!);
      return next;
    });
  /** The arrows in the open link's box, which follows it. */
  const move = (from: number, to: number) => {
    reorder(from, to);
    setOpen(to);
  };
  /**
   * Dragging with a mouse (on a touch screen: the arrows in the link's box). The link moves once
   * the pointer passes the middle of another, so links of different widths don't swap to and fro.
   */
  const press = (e: React.PointerEvent, start: number) => {
    justDragged.current = false;
    if (disabled || links.length < 2 || e.pointerType === "touch" || e.button !== 0) return;
    const { clientX, clientY } = e;
    let at = start;
    let dragging = false;
    const onMove = (ev: PointerEvent) => {
      if (!dragging) {
        if (Math.hypot(ev.clientX - clientX, ev.clientY - clientY) < 6) return;
        dragging = true;
        setOpen(null);
        setDragged(at);
      }
      const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>("[data-link]");
      if (!over || over.parentElement !== list.current) return;
      const to = Number(over.dataset.link);
      const box = over.getBoundingClientRect();
      const passed = to > at ? ev.clientX > box.left + box.width / 2 : ev.clientX < box.left + box.width / 2;
      if (to === at || !passed) return;
      reorder(at, to);
      at = to;
      setDragged(to);
    };
    const onEnd = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
      justDragged.current = dragging;
      setDragged(null);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
  };
  const remove = (i: number) => {
    set(path, (current: LinkItem[] | undefined) => (current ?? []).filter((_, j) => j !== i));
    setOpen(null);
  };

  const opened = open !== null ? links[open] : undefined;
  return (
    <div role="group" aria-label="Links" className="flex min-w-0 flex-col gap-3 sm:col-span-2">
      <p className={labelClass}>
        Links <span className="font-normal text-moss">({links.length})</span>
      </p>
      {errors[key] ? <p className="text-[0.85rem] text-alert">{errors[key]}</p> : null}
      {links.length ? (
        <>
          <ol ref={list} className="flex flex-wrap gap-2" aria-label="Links, in page order">
            {links.map((l, i) => {
              const bad = isHidden(l) || errorAt(i);
              return (
                <li
                  key={i}
                  data-link={i}
                  className={`flex max-w-full items-center rounded-full border text-[0.9rem] ${dragged === i ? "opacity-40" : ""} ${
                    bad ? "border-alert/50 bg-alert/5 text-alert" : !l.href ? "border-ink/20 border-dashed text-moss" : "border-mandarin/30 bg-mandarin/12 text-river-deep"
                  } ${open === i ? "ring-2 ring-river" : ""}`}
                >
                  <button
                    type="button"
                    aria-expanded={open === i}
                    aria-label={`${l.label || "Unnamed link"}${isHidden(l) ? ", its page isn't on the site" : !l.href ? ", no page" : ""}: edit`}
                    onPointerDown={(e) => press(e, i)}
                    onClick={() => {
                      if (justDragged.current) justDragged.current = false;
                      else setOpen(open === i ? null : i);
                    }}
                    className={`min-w-0 truncate select-none rounded-l-full py-1.5 pl-3.5 font-medium ${disabled ? "pr-3.5" : "pr-1.5"} ${disabled || links.length < 2 ? "" : "cursor-grab"}`}
                  >
                    {l.label || "Unnamed link"}
                    {!l.href ? <span className="font-normal"> (no page)</span> : null}
                  </button>
                  {!disabled ? (
                    <button type="button" onClick={() => remove(i)} aria-label={`Remove ${l.label || "this link"}`} className="mr-1 grid size-6 shrink-0 place-items-center rounded-full transition-colors hover:bg-ink/10">
                      <CrossIcon className="text-[0.7rem]" />
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ol>
          <p className="text-[0.82rem] text-moss">
            Click a link to rename it or change its page{links.length > 1 ? "; drag it to change the order" : ""}.
            {links.some(isHidden) ? " Red ones open a page that isn't on the site now, so the website hides them." : ""}
          </p>
        </>
      ) : (
        <p className="text-[0.88rem] text-moss">No links yet. Find a page below and click it. A section without links isn&apos;t shown on the page.</p>
      )}

      {open !== null && opened ? (
        <div className="grid gap-4 rounded-xl border-2 border-river bg-white p-4 sm:grid-cols-2">
          <Text key={`name-${open}`} path={[...path, open, "label"]} label="Name on the page" wide maxLength={200} />
          <PageLinkPicker key={`page-${open}`} path={[...path, open, "href"]} label="Opens" />
          <div className="flex items-center gap-2 sm:col-span-2">
            {!disabled && links.length > 1 ? (
              <>
                <IconButton label="Move earlier" disabled={open === 0} onClick={() => move(open, open - 1)}>
                  <ArrowLeftIcon />
                </IconButton>
                <IconButton label="Move later" disabled={open === links.length - 1} onClick={() => move(open, open + 1)}>
                  <ArrowRightIcon />
                </IconButton>
              </>
            ) : null}
            <button type="button" onClick={() => setOpen(null)} className="ml-auto text-[0.9rem] font-medium text-river underline underline-offset-4">
              Done
            </button>
          </div>
        </div>
      ) : null}

      {!disabled && links.length < 100 ? (
        <div className="flex flex-col gap-1.5">
          <p className={labelClass}>Add a link</p>
          <PageSearchBox
            id={`${key.replace(/\./g, "-")}-add`}
            label="Find a page to add"
            pages={pages}
            placeholder="Find a page to add, e.g. Shillong to Dawki"
            chosen={links.map((l) => l.href)}
            keepOpen
            onPick={(page) => {
              const at = links.findIndex((l) => l.href === page.href);
              if (at >= 0) return remove(at);
              set(path, (current: LinkItem[] | undefined) => [...(current ?? []), { label: page.text ?? page.title, href: page.href }]);
              setOpen(null);
            }}
          />
          <p className="text-[0.82rem] text-moss">Click a page to add it; click it again to take it off. Its name fills in by itself.</p>
        </div>
      ) : null}
    </div>
  );
}
