"use client";

/**
 * A destination's Tours or Things to do list in the admin (decided 14 Dec 2026): the tours
 * and experiences that tick this destination, which can only be arranged here. Adding or
 * removing is done in each one's own editor ("Where this shows"). Items not arranged yet
 * are first, marked, until the list is arranged and saved; that is also the website's order.
 *
 * Also an attraction's "Tours and experiences that visit it" (16 Dec 2026), with `fresh="last"`:
 * items not arranged yet come after the arranged ones, the newest last.
 *
 * Arranging: drag a row by its handle (mouse or finger; the page scrolls when the pointer
 * nears the top or bottom of the window), or use the buttons (also the keyboard way).
 */
import { useEffect, useRef, useState } from "react";
import { getAt, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { labelClass } from "@/features/admin-shell/components/ui";
import { ArrowUpRightIcon } from "@/ui/icons";
import { arrange } from "../../arrange";

export type ArrangeItem = {
  /** What the order list stores: a tour's address, or "experience:<slug>" / "tour:<slug>". */
  key: string;
  title: string;
  /** Short note after the name: "experience", "draft, not shown"… */
  note?: string;
  /** Its admin edit page; none = no Edit link. */
  href?: string;
  createdAt: string;
};

const moveButton =
  "grid h-8 min-w-8 place-items-center rounded-full border border-ink/15 bg-white px-2 text-[0.8rem] text-ink transition-colors hover:border-ink/40 disabled:cursor-not-allowed disabled:opacity-35";

/** How close to the window's top or bottom edge (px) the page starts scrolling while dragging. */
const EDGE = 90;

type Drag = { key: string; from: number; to: number; y: number };

export function ArrangeList({
  path,
  label,
  items,
  empty,
  fresh: freshAt = "first",
  unplacedNote,
}: {
  path: Path;
  label: string;
  items: ArrangeItem[];
  empty: React.ReactNode;
  /** Where items not arranged yet go, on the website too: first (newest first) or last (newest last). */
  fresh?: "first" | "last";
  /** What the box says about items not arranged yet, after "1 is" / "3 are"; default: new tours' wording. */
  unplacedNote?: string;
}) {
  const { data, set, disabled } = useEditor();
  const order = (getAt(data, path) as string[] | undefined) ?? [];
  const placed = new Set(order);
  const shown = arrange(items, order, freshAt);
  const fresh = shown.filter((i) => !placed.has(i.key)).length;

  const [drag, setDragState] = useState<Drag | null>(null);
  const rows = useRef(new Map<string, HTMLLIElement>());
  // The pointer listeners read the latest drag from here (they are set once per drag).
  const dragRef = useRef<Drag | null>(null);
  const setDrag = (d: Drag | null) => {
    dragRef.current = d;
    setDragState(d);
  };

  // Any move saves the whole list as shown, so new items become arranged where they are.
  const move = (from: number, to: number) => {
    const keys = shown.map((i) => i.key);
    const [key] = keys.splice(from, 1);
    keys.splice(Math.max(0, Math.min(keys.length, to)), 0, key!);
    set(path, keys);
  };

  /** The place in the list (without the dragged row) the pointer is over. */
  const targetAt = (y: number, dragged: string) => {
    const others = shown.filter((i) => i.key !== dragged);
    let to = others.length;
    for (let i = 0; i < others.length; i++) {
      const box = rows.current.get(others[i]!.key)?.getBoundingClientRect();
      if (box && y < box.top + box.height / 2) {
        to = i;
        break;
      }
    }
    return to;
  };

  // While dragging: follow the pointer, scroll near the window's edges, drop on release.
  useEffect(() => {
    if (!drag) return;
    let frame = 0;
    const scroll = () => {
      const d = dragRef.current;
      if (d) {
        const speed = d.y < EDGE ? -(EDGE - d.y) / 4 : d.y > window.innerHeight - EDGE ? (d.y - (window.innerHeight - EDGE)) / 4 : 0;
        if (speed) {
          window.scrollBy(0, speed);
          setDrag({ ...d, to: targetAt(d.y, d.key) });
        }
      }
      frame = requestAnimationFrame(scroll);
    };
    frame = requestAnimationFrame(scroll);
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (d) setDrag({ ...d, y: e.clientY, to: targetAt(e.clientY, d.key) });
    };
    const onUp = () => {
      const d = dragRef.current;
      setDrag(null);
      if (d && d.to !== d.from) move(d.from, d.to);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrag(null);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("keydown", onKey);
    };
    // Listeners are set once per drag; they read the latest drag from the ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag?.key]);

  // The list as it would be if dropped now: the dragged row sits where it would land.
  const preview = (() => {
    if (!drag) return shown;
    const list = shown.filter((i) => i.key !== drag.key);
    list.splice(drag.to, 0, shown[drag.from]!);
    return list;
  })();

  return (
    <div className="flex min-w-0 flex-col gap-2 sm:col-span-2">
      <p className={labelClass}>
        {label} ({shown.length})
      </p>
      {!disabled && shown.length > 1 ? <p className="text-[0.82rem] text-moss">Drag a row by its handle (⠿) to place it anywhere, or use the arrows. Save to keep the order.</p> : null}
      {fresh ? (
        <p className="rounded-xl border border-mandarin/40 bg-mandarin/8 px-3 py-2 text-[0.85rem]">
          {fresh === 1 ? "1 is" : `${fresh} are`} {unplacedNote ?? `new and not arranged yet: shown ${freshAt === "first" ? "first on the website, newest first" : "last on the website, newest last"}`}. Move any item (or press “Keep this order”) and save to arrange them.
          {!disabled ? (
            <button type="button" onClick={() => set(path, shown.map((i) => i.key))} className="ml-2 font-medium text-river underline underline-offset-4">
              Keep this order
            </button>
          ) : null}
        </p>
      ) : null}
      {shown.length ? (
        <ol className={`flex flex-col divide-y divide-ink/8 rounded-xl border border-ink/10 bg-white ${drag ? "cursor-grabbing select-none" : ""}`}>
          {preview.map((item, i) => {
            const at = shown.findIndex((s) => s.key === item.key);
            const dragging = drag?.key === item.key;
            return (
              <li
                key={item.key}
                ref={(el) => {
                  if (el) rows.current.set(item.key, el);
                  else rows.current.delete(item.key);
                }}
                className={`flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 transition-colors ${dragging ? "relative z-10 rounded-lg bg-river/8 shadow-[0_6px_20px_-8px_rgba(0,0,0,0.35)] ring-2 ring-river" : ""}`}
              >
                {!disabled ? (
                  <span
                    role="button"
                    tabIndex={-1}
                    aria-label={`Drag ${item.title} to move it`}
                    title="Drag to move"
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      e.preventDefault();
                      setDrag({ key: item.key, from: at, to: at, y: e.clientY });
                    }}
                    className="grid h-8 w-6 shrink-0 cursor-grab touch-none place-items-center rounded text-[1.1rem] leading-none text-moss hover:bg-ink/6 hover:text-ink active:cursor-grabbing"
                  >
                    ⠿
                  </span>
                ) : null}
                <span className="w-7 shrink-0 text-right font-mono text-[0.8rem] text-moss tabular-nums">{i + 1}</span>
                <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-[0.9rem]">
                  <span className="font-medium">{item.title}</span>
                  {item.note ? <span className="text-[0.8rem] text-moss">{item.note}</span> : null}
                  {!placed.has(item.key) ? <span className="rounded-full bg-mandarin/15 px-2 py-0.5 text-[0.75rem] font-medium">{unplacedNote ? "Not arranged yet" : "New, not arranged yet"}</span> : null}
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  <button type="button" className={moveButton} disabled={disabled || at === 0} onClick={() => move(at, 0)} aria-label={`Move ${item.title} to the top`} title="To the top">
                    ⤒
                  </button>
                  <button type="button" className={moveButton} disabled={disabled || at === 0} onClick={() => move(at, at - 1)} aria-label={`Move ${item.title} up`} title="Up">
                    ↑
                  </button>
                  <button type="button" className={moveButton} disabled={disabled || at === shown.length - 1} onClick={() => move(at, at + 1)} aria-label={`Move ${item.title} down`} title="Down">
                    ↓
                  </button>
                  <button type="button" className={moveButton} disabled={disabled || at === shown.length - 1} onClick={() => move(at, shown.length - 1)} aria-label={`Move ${item.title} to the bottom`} title="To the bottom">
                    ⤓
                  </button>
                  {item.href ? (
                    <a href={item.href} target="_blank" rel="noopener noreferrer" className="ml-1 inline-flex items-center gap-1 text-[0.85rem] font-medium text-river underline underline-offset-4">
                      Edit <ArrowUpRightIcon />
                    </a>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="text-[0.9rem] text-moss">{empty}</p>
      )}
    </div>
  );
}
