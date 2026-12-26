"use client";

/**
 * A list of photos in an editor (client request, 26 Dec 2026): small photos side by side with
 * their position under each, two buttons that take many at once ("Upload", "Choose from
 * gallery"), and dragging to reorder. With a mouse the drag starts at once; on a touch screen
 * after a short press, so the page still scrolls. A click on a photo opens its few details under
 * the row, with its position as a number too (for the keyboard, and for moving photo 80 to 1).
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FieldShell, fieldId, getAt, pathKey, PhotoAlt, PhotoThumb, RemovePhoto, Text, useEditor, type Path } from "./form-kit";
import { inputClass, labelClass } from "./ui";
import { PhotoButtons } from "@/features/media/components/photo-buttons";

type Photo = string | { src: string; alt?: string };
const srcOf = (photo: Photo) => (typeof photo === "string" ? photo : photo.src);

function moved<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}

/** A finger must rest this long before a photo is picked up; moving sooner scrolls the page. */
const PRESS_MS = 300;
/** A mouse must move this far before a click becomes a drag. */
const MOVE_PX = 5;
/** Near the top or bottom of the window a dragged photo scrolls the page. */
const EDGE_PX = 90;

type Drag = { from: number; to: number; x: number; y: number; width: number; dx: number; dy: number };

export function PhotoList({
  path,
  label,
  hint,
  min = 0,
  max = Infinity,
  plain = false,
  caption,
}: {
  path: Path;
  label: string;
  hint?: string;
  min?: number;
  max?: number;
  /** The list holds plain addresses, not `{ src, alt }`. */
  plain?: boolean;
  /** One more text per photo: its key in the photo and its hint. */
  caption?: { key: string; hint?: string };
}) {
  const { data, set, errors, disabled } = useEditor();
  const photos = (getAt(data, path) as Photo[] | undefined) ?? [];
  const filled = photos.filter(srcOf).length;
  const id = fieldId(path);
  const key = pathKey(path);
  const listError = errors[key];
  const [openAt, setOpenAt] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [removed, setRemoved] = useState<{ photo: Photo; at: number } | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const row = useRef<HTMLUListElement>(null);
  const stop = useRef<(() => void) | null>(null);
  // The click that ends a drag must not open the photo.
  const justDragged = useRef(false);
  useEffect(() => () => stop.current?.(), []);

  const errorsAt = (i: number) => Object.entries(errors).flatMap(([k, message]) => (k === `${key}.${i}` || k.startsWith(`${key}.${i}.`) ? [message] : []));
  const open = openAt !== null && openAt < photos.length ? openAt : null;

  const move = (from: number, to: number) => {
    if (from === to) return;
    set(path, (current: Photo[] | undefined) => moved(current ?? [], from, to));
    setRemoved(null);
    setOpenAt((at) => (at === from ? to : null));
  };

  const add = (urls: string[]) => {
    const here = new Set(photos.map(srcOf));
    const fresh = [...new Set(urls)].filter((url) => !here.has(url));
    const again = urls.length - fresh.length;
    setNote(again ? `${again} ${again === 1 ? "photo was" : "photos were"} already here and left out.` : "");
    setRemoved(null);
    if (!fresh.length) return;
    // From the latest list, since an upload adds its photos one by one; empty places go.
    set(path, (current: Photo[] | undefined) => [...(current ?? []).filter(srcOf), ...fresh.map((src) => (plain ? src : { src, alt: "" }))]);
  };

  const remove = (at: number) => {
    setRemoved({ photo: photos[at]!, at });
    setOpenAt(null);
    setNote("");
    set(path, (current: Photo[] | undefined) => (current ?? []).filter((_, i) => i !== at));
  };

  function press(e: React.PointerEvent<HTMLElement>, from: number) {
    justDragged.current = false;
    if (disabled || e.button !== 0 || photos.length < 2 || !row.current) return;
    stop.current?.();
    const list = row.current;
    const touch = e.pointerType !== "mouse";
    const pointer = e.pointerId;
    const start = { x: e.clientX, y: e.clientY };
    const tile = e.currentTarget.getBoundingClientRect();
    let at = start;
    let on = false;
    let to = from;
    let frame = 0;
    // Every place's middle inside the row, measured once: the photos are all the same size.
    let places: { x: number; y: number }[] = [];

    const place = () => {
      const box = list.getBoundingClientRect();
      const x = at.x - box.left;
      const y = at.y - box.top;
      let best = Infinity;
      places.forEach((p, i) => {
        const far = (p.x - x) ** 2 + (p.y - y) ** 2;
        if (far < best) [best, to] = [far, i];
      });
      setDrag({ from, to, x: at.x, y: at.y, width: tile.width, dx: start.x - tile.left, dy: start.y - tile.top });
    };
    const scroll = () => {
      const by = at.y < EDGE_PX ? at.y - EDGE_PX : at.y > window.innerHeight - EDGE_PX ? at.y - window.innerHeight + EDGE_PX : 0;
      if (by) {
        window.scrollBy(0, by / 6);
        place();
      }
      frame = requestAnimationFrame(scroll);
    };
    const begin = () => {
      const box = list.getBoundingClientRect();
      places = [...list.children].map((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2 };
      });
      on = true;
      justDragged.current = true;
      frame = requestAnimationFrame(scroll);
      place();
    };
    const timer = touch ? window.setTimeout(begin, PRESS_MS) : 0;
    const end = (drop: boolean) => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("touchmove", onTouch);
      window.removeEventListener("keydown", onKey, true);
      stop.current = null;
      setDrag(null);
      if (on && drop) move(from, to);
    };
    const onMove = (m: PointerEvent) => {
      if (m.pointerId !== pointer) return;
      at = { x: m.clientX, y: m.clientY };
      if (on) return place();
      const far = Math.hypot(at.x - start.x, at.y - start.y) > (touch ? 10 : MOVE_PX);
      if (far && touch) end(false);
      else if (far) begin();
    };
    const onUp = (m: PointerEvent) => m.pointerId === pointer && end(true);
    const onCancel = (m: PointerEvent) => m.pointerId === pointer && end(false);
    // While a photo is held, the finger moves the photo, not the page.
    const onTouch = (m: TouchEvent) => on && m.cancelable && m.preventDefault();
    const onKey = (k: KeyboardEvent) => {
      if (k.key !== "Escape" || !on) return;
      k.stopPropagation();
      end(false);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("touchmove", onTouch, { passive: false });
    window.addEventListener("keydown", onKey, true);
    stop.current = () => end(false);
  }

  // While dragging, the others already make room.
  const order = photos.map((_, i) => i);
  const shown = drag ? moved(order, drag.from, drag.to) : order;

  return (
    <div role="group" aria-labelledby={`${id}-label`} className="flex min-w-0 flex-col gap-3 sm:col-span-2">
      <div>
        <p id={`${id}-label`} className={labelClass}>
          {label} <span className="font-normal text-moss">({filled})</span>
        </p>
        {hint ? <p className="text-[0.82rem] text-moss">{hint}</p> : null}
        {listError ? (
          <p id={id} tabIndex={-1} className="mt-1 text-[0.85rem] text-alert">
            {listError}
          </p>
        ) : null}
      </div>

      {!disabled && filled < max ? <PhotoButtons onPickMany={(picked) => add(picked.map((p) => p.url))} room={max - filled} /> : null}
      {!disabled && filled >= max ? <p className="text-[0.85rem] text-moss">That&apos;s all {max} photos. Remove one to add another.</p> : null}
      <p role="status" className="text-[0.85rem] text-moss empty:hidden">
        {note}
        {removed ? (
          <>
            Photo {removed.at + 1} removed.{" "}
            <button
              type="button"
              onClick={() => {
                set(path, (current: Photo[] | undefined) => [...(current ?? []).slice(0, removed.at), removed.photo, ...(current ?? []).slice(removed.at)]);
                setRemoved(null);
              }}
              className="font-medium text-river underline underline-offset-4"
            >
              Undo
            </button>
          </>
        ) : null}
      </p>

      {/* A new record starts with empty places: they show only when saving asks for them. */}
      {filled || photos.some((_, i) => errorsAt(i).length) ? (
        <>
          <ul ref={row} className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-3">
            {shown.map((i, position) => {
              const src = srcOf(photos[i]!);
              const bad = errorsAt(i).length > 0;
              return (
                <li key={i} id={fieldId([...path, i])} tabIndex={-1} className="flex min-w-0 flex-col items-center gap-1.5">
                  <div className={`relative aspect-[4/3] w-full overflow-clip rounded-lg border bg-fog ${drag?.from === i ? "opacity-35 ring-2 ring-river" : open === i ? "border-river ring-2 ring-river" : bad ? "border-alert ring-2 ring-alert" : "border-ink/10"}`}>
                    <button
                      type="button"
                      aria-label={`Photo ${position + 1} of ${photos.length}: open its details`}
                      aria-expanded={open === i}
                      onPointerDown={(e) => press(e, i)}
                      onContextMenu={(e) => (e.nativeEvent as PointerEvent).pointerType === "touch" && e.preventDefault()}
                      onClick={() => {
                        if (justDragged.current) justDragged.current = false;
                        else setOpenAt(open === i ? null : i);
                      }}
                      className={`block size-full select-none [-webkit-touch-callout:none] ${disabled || photos.length < 2 ? "" : drag ? "cursor-grabbing" : "cursor-grab"}`}
                    >
                      {src ? <PhotoThumb key={src} src={src} /> : <span className="grid size-full place-items-center text-[0.78rem] text-moss">No photo</span>}
                    </button>
                    {!disabled ? <RemovePhoto label={`Remove photo ${position + 1}`} disabled={photos.length <= min || Boolean(drag)} onClick={() => remove(i)} /> : null}
                  </div>
                  <span className="min-w-7 rounded-full bg-river/10 px-2 py-0.5 text-center font-mono text-[0.78rem] font-semibold text-river tabular-nums">{position + 1}</span>
                </li>
              );
            })}
          </ul>
          {!disabled && photos.length > 1 ? <p className="text-[0.82rem] text-moss">Drag a photo to change its position (on a phone, press and hold it first). Click one for its details.</p> : null}
        </>
      ) : null}

      {open !== null ? (
        <div className="grid gap-5 rounded-xl border-2 border-river bg-white p-4 sm:grid-cols-2">
          <FieldShell id={`${id}-position`} label={`Position of photo ${open + 1}`}>
            <select id={`${id}-position`} value={open} disabled={disabled || photos.length < 2} onChange={(e) => move(open, Number(e.target.value))} className={inputClass()}>
              {photos.map((_, i) => (
                <option key={i} value={i}>
                  {i + 1}
                </option>
              ))}
            </select>
          </FieldShell>
          {caption ? <Text path={[...path, open, caption.key]} label="Caption" optional hint={caption.hint} /> : null}
          {plain ? null : (
            <div className="sm:col-span-2">
              <PhotoAlt path={[...path, open, "alt"]} />
            </div>
          )}
          {errorsAt(open).map((message) => (
            <p key={message} className="text-[0.85rem] text-alert sm:col-span-2">
              {message}
            </p>
          ))}
        </div>
      ) : null}

      {drag
        ? createPortal(
            <div aria-hidden="true" style={{ left: drag.x - drag.dx, top: drag.y - drag.dy, width: drag.width }} className="pointer-events-none fixed z-[80] aspect-[4/3] cursor-grabbing overflow-clip rounded-lg shadow-[0_18px_40px_-12px_rgb(8_44_41/0.6)] ring-2 ring-river">
              <PhotoThumb src={srcOf(photos[drag.from]!)} />
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
