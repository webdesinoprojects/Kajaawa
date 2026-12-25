"use client";

/**
 * The live preview beside an editor (client request, 24 Dec 2026): the real page in a frame,
 * redrawn a moment after typing stops, before anything is saved. Computer or phone size. On
 * small screens it covers the editor until closed. The line between the two is dragged (or moved with
 * the arrow keys) to give either side more room; the width is remembered on this computer.
 *
 * Required texts and photos still empty show as stand-ins (fill-blanks.ts), so a new page can be
 * seen from the start. While the data can't be shown (a choice or a number is missing), the last
 * good version stays and a line says what is missing.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ADMIN_API, ADMIN_BASE } from "@/config/admin";
import { spinner } from "@/features/admin-shell/components/ui";
import type { ApiBody } from "@/server/utils/api-response";
import { CrossIcon } from "@/ui/icons";
import { fillBlanks } from "../fill-blanks";
import { PREVIEW_CHOICE_EVENT, PREVIEW_FRAME_NAME, PREVIEW_PICK_EVENT, type FromFrame, type PreviewChoice, type PreviewKind, type ToFrame } from "../live-preview";

/** What an editor passes to have a live preview. */
export type LivePreviewConfig<T> = {
  kind: PreviewKind;
  /**
   * For a record with several pages (a destination): the one the open tab and section edit, as the
   * preview page's `?page=`. undefined = none of its own (Settings): the last one stays.
   * `chosen`: what was picked inside each section (its theme page).
   */
  pageOf?: (tab: string, section: string, chosen: Readonly<Record<string, string>>) => string | undefined;
  /** Editor section id → the part of the page it edits (a CSS selector, "top" or "end"). */
  targets: Record<string, string>;
  /** Fills what a new record can't have yet (its address), so it can be shown. */
  prepare?: (data: T) => T;
};

/** The preview's share of the window, in percent. */
const WIDTH = { standard: 54, min: 28, max: 74, step: 3 } as const;
const WIDTH_KEY = "kajaawa-preview-width";
/** Below this many pixels the form's side-by-side boxes go under each other. */
const NARROW_FORM_PX = 560;

const clampWidth = (n: number) => Math.round(Math.min(WIDTH.max, Math.max(WIDTH.min, n)) * 10) / 10;

function savedWidth(): number {
  try {
    const n = Number(localStorage.getItem(WIDTH_KEY));
    return n ? clampWidth(n) : WIDTH.standard;
  } catch {
    return WIDTH.standard; // storage is off in this browser
  }
}

const TYPING_PAUSE_MS = 800;
/** No answer from the frame after this long (it left the page, or its login ended): load it again. */
const FRAME_ANSWER_MS = 20_000;
const SIZES = { computer: { label: "Computer", width: 1280 }, phone: { label: "Phone", width: 390 } } as const;
type Size = keyof typeof SIZES;

type State = { kind: "loading" } | { kind: "ok" } | { kind: "waiting"; message: string } | { kind: "failed"; message: string };

export function LivePreviewPanel<T extends object>({
  config,
  data,
  check,
  nameOf,
  section,
  tab,
  onClose,
}: {
  config: LivePreviewConfig<T>;
  data: T;
  check: (data: T) => Record<string, string> | null;
  /** "packages.0.name" → "Package 1 › Name". */
  nameOf: (key: string) => string;
  /** The editor section in view. */
  section: string;
  /** The editor tab that is open ("" = it has none). */
  tab: string;
  onClose: () => void;
}) {
  const [id] = useState(() => crypto.randomUUID());
  const [size, setSize] = useState<Size>(() => (window.innerWidth < 1024 ? "phone" : "computer"));
  const [state, setState] = useState<State>({ kind: "loading" });
  const [note, setNote] = useState<string | null>(null);
  // Set once the first data is on the server; a new `n` loads the frame again.
  const [frame, setFrame] = useState<{ n: number } | null>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const ready = useRef(false);
  const seq = useRef(0);
  const answerTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pick = useRef<number | undefined>(undefined);
  const target = config.targets[section];
  const targetRef = useRef(target);
  // Data sent while the frame was still loading: it may have drawn the version before.
  const stale = useRef(false);

  // Which of the record's pages is shown; one without a page of its own keeps the last.
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const asked = config.pageOf?.(tab, section, chosen);
  const [page, setPage] = useState(asked ?? "");
  if (asked !== undefined && asked !== page) {
    setPage(asked);
    setState({ kind: "loading" });
  }
  useEffect(
    () => () => {
      ready.current = false; // another page loads in a new frame
    },
    [page],
  );

  const post = (message: ToFrame) => frameRef.current?.contentWindow?.postMessage(message, window.location.origin);

  /** Asks the frame to draw the newest data; loads it again if it doesn't answer. */
  const redraw = () => {
    stale.current = false;
    post({ type: "kajaawa-preview:refresh", seq: ++seq.current });
    clearTimeout(answerTimer.current);
    answerTimer.current = setTimeout(() => {
      ready.current = false;
      setFrame((f) => ({ n: (f?.n ?? 0) + 1 }));
    }, FRAME_ANSWER_MS);
  };

  // Send what is typed, once typing pauses. A newer change cancels an older request.
  useEffect(() => {
    const abort = new AbortController();
    const timer = setTimeout(
      async () => {
        const missing = (fields: Record<string, string>) => {
          const [key, message] = Object.entries(fields)[0] ?? ["", "Something is missing."];
          setState({ kind: "waiting", message: `${key ? `${nameOf(key)}: ` : ""}${message}` });
        };
        const { data: shown, problems } = fillBlanks(config.prepare ? config.prepare(data) : data, check, nameOf);
        if (problems) return missing(problems);
        try {
          const res = await fetch(`${ADMIN_API}/live-preview/${config.kind}/`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ id, data: shown }),
            signal: abort.signal,
          });
          const reply = (await res.json()) as ApiBody;
          if (abort.signal.aborted) return;
          if (!reply.ok) {
            if (reply.error.fields) return missing(reply.error.fields);
            return setState({ kind: "failed", message: reply.error.message });
          }
        } catch {
          if (!abort.signal.aborted) setState({ kind: "failed", message: "Couldn't reach the server. The preview updates on your next change." });
          return;
        }
        if (!ready.current) {
          stale.current = true;
          return setFrame((f) => f ?? { n: 1 });
        }
        setState({ kind: "loading" });
        redraw();
      },
      seq.current || ready.current ? TYPING_PAUSE_MS : 0,
    );
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
    // Only a change of the data sends it again; the rest is fixed for one editor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  useEffect(() => () => clearTimeout(answerTimer.current), []);

  // What the frame says.
  useEffect(() => {
    let noteTimer: ReturnType<typeof setTimeout> | undefined;
    const onMessage = (e: MessageEvent<FromFrame>) => {
      if (e.origin !== window.location.origin || !frameRef.current || e.source !== frameRef.current.contentWindow) return;
      switch (e.data?.type) {
        case "kajaawa-preview:ready":
          ready.current = true;
          clearTimeout(answerTimer.current);
          if (stale.current && seq.current) redraw();
          else {
            stale.current = false;
            setState((s) => (s.kind === "loading" ? { kind: "ok" } : s));
          }
          post({ type: "kajaawa-preview:show", target: targetRef.current, pick: pick.current });
          break;
        case "kajaawa-preview:shown":
          if (e.data.seq !== seq.current) break;
          clearTimeout(answerTimer.current);
          setState((s) => (s.kind === "loading" ? { kind: "ok" } : s));
          break;
        case "kajaawa-preview:blocked":
          setNote(e.data.what === "form" ? "Nothing is sent or booked from the preview." : "Links don't open in the preview.");
          clearTimeout(noteTimer);
          noteTimer = setTimeout(() => setNote(null), 3500);
          break;
      }
    };
    window.addEventListener("message", onMessage);
    return () => {
      clearTimeout(noteTimer);
      window.removeEventListener("message", onMessage);
    };
    // `redraw` only uses refs and setters, so the first one stays right.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Follow the editor: the section in view, and the package being edited.
  useEffect(() => {
    targetRef.current = target;
    if (target && ready.current) post({ type: "kajaawa-preview:show", target });
  }, [target]);
  useEffect(() => {
    const show = (index: number) => {
      if (index === pick.current) return;
      pick.current = index;
      if (ready.current) post({ type: "kajaawa-preview:show", target: targetRef.current, pick: index });
    };
    const onPick = (e: Event) => show((e as CustomEvent<number>).detail);
    // Any field of a package ("f-packages-2-name") shows that package.
    const onFocus = (e: FocusEvent) => {
      const found = /^f-packages-(\d+)(-|$)/.exec((e.target as HTMLElement | null)?.id ?? "");
      if (found) show(Number(found[1]));
    };
    const onChoice = (e: Event) => {
      const { section: of, key } = (e as CustomEvent<PreviewChoice>).detail;
      setChosen((c) => (c[of] === key ? c : { ...c, [of]: key }));
    };
    window.addEventListener(PREVIEW_PICK_EVENT, onPick);
    window.addEventListener(PREVIEW_CHOICE_EVENT, onChoice);
    document.addEventListener("focusin", onFocus);
    return () => {
      window.removeEventListener(PREVIEW_CHOICE_EVENT, onChoice);
      window.removeEventListener(PREVIEW_PICK_EVENT, onPick);
      document.removeEventListener("focusin", onFocus);
    };
  }, []);

  // Makes room beside it: the admin menu and the section menu step aside (admin-shell.tsx, content-editor.tsx).
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.preview = "open";
    return () => {
      delete root.dataset.preview;
      delete root.dataset.previewForm;
      root.style.removeProperty("--preview-w");
    };
  }, []);

  // How much of the window it takes.
  const [share, setShare] = useState(savedWidth);
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      root.style.setProperty("--preview-w", `${share}vw`);
      // One column of boxes when the form is left with little room.
      if (window.innerWidth >= 1024 && window.innerWidth * (1 - share / 100) < NARROW_FORM_PX) root.dataset.previewForm = "narrow";
      else delete root.dataset.previewForm;
    };
    apply();
    window.addEventListener("resize", apply);
    return () => window.removeEventListener("resize", apply);
  }, [share]);
  const resize = useCallback((next: number) => {
    const n = clampWidth(next);
    setShare(n);
    try {
      localStorage.setItem(WIDTH_KEY, String(n));
    } catch {
      // Not remembered; it still works now.
    }
  }, []);
  const [dragging, setDragging] = useState(false);

  // The page is drawn at its real width and scaled to fit the panel.
  const boxRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setBox({ width: el.clientWidth, height: el.clientHeight }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const width = SIZES[size].width;
  const scale = box.width ? Math.min(1, box.width / width) : 1;

  return (
    <aside aria-label="Live preview" className="fixed inset-0 z-50 flex flex-col bg-ink lg:left-auto lg:w-[var(--preview-w,54vw)]">
      {/* The line to drag. Wider than it looks, so it is easy to catch. */}
      <div
        role="separator"
        tabIndex={0}
        aria-label="Preview width"
        aria-orientation="vertical"
        aria-valuemin={WIDTH.min}
        aria-valuemax={WIDTH.max}
        aria-valuenow={Math.round(share)}
        title="Drag to make the preview wider or narrower. Double-click for the standard width."
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId); // keeps following over the page in the frame
          setDragging(true);
        }}
        onPointerMove={(e) => dragging && resize(((document.documentElement.clientWidth - e.clientX) / window.innerWidth) * 100)}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        onDoubleClick={() => resize(WIDTH.standard)}
        onKeyDown={(e) => {
          const by = e.key === "ArrowLeft" ? WIDTH.step : e.key === "ArrowRight" ? -WIDTH.step : 0;
          if (!by) return;
          e.preventDefault();
          resize(share + by);
        }}
        className="group absolute inset-y-0 -left-2 z-10 hidden w-4 cursor-col-resize touch-none items-center justify-center select-none focus-visible:outline-none lg:flex"
      >
        <span className={`h-full w-1 transition-colors group-hover:bg-mandarin group-focus-visible:bg-mandarin ${dragging ? "bg-mandarin" : "bg-ink"}`} />
        <span aria-hidden="true" className={`absolute grid h-14 w-4 place-items-center rounded-full text-[0.7rem] leading-none text-white transition-colors group-hover:bg-mandarin group-focus-visible:bg-mandarin ${dragging ? "bg-mandarin" : "bg-river"}`}>
          ⋮
        </span>
      </div>
      <div className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 text-fog">
        <p className="font-display text-[1rem] font-semibold">Preview</p>
        <p role="status" className={`flex min-w-0 flex-1 items-center gap-2 text-[0.85rem] ${state.kind === "waiting" || state.kind === "failed" ? "text-[#ffd48a]" : "text-fog/70"}`}>
          {state.kind === "loading" ? <span aria-hidden="true" className={spinner} /> : null}
          <span className="line-clamp-2">
            {note ?? (state.kind === "loading" ? "Updating…" : state.kind === "ok" ? "Shows your changes. Nothing is live until you save." : state.kind === "waiting" ? `To update, fix ${state.message}` : state.message)}
          </span>
        </p>
        <div role="group" aria-label="Screen size" className="flex rounded-xl bg-white/10 p-1 text-[0.85rem]">
          {(Object.keys(SIZES) as Size[]).map((s) => (
            <button key={s} type="button" aria-pressed={size === s} onClick={() => setSize(s)} className="cursor-pointer rounded-lg px-3 py-1.5 font-medium aria-pressed:bg-fog aria-pressed:text-ink">
              {SIZES[s].label}
            </button>
          ))}
        </div>
        <button type="button" onClick={onClose} aria-label="Close preview" title="Close preview" className="grid size-9 cursor-pointer place-items-center rounded-xl text-[1.05rem] hover:bg-white/10">
          <CrossIcon />
        </button>
      </div>
      <div ref={boxRef} className="relative min-h-0 flex-1 overflow-hidden bg-ink">
        {frame && box.width ? (
          <iframe
            key={`${frame.n}:${page}`}
            ref={frameRef}
            name={PREVIEW_FRAME_NAME}
            title="The page as visitors would see it"
            src={`${ADMIN_BASE}/live-preview/${config.kind}/${id}/${page ? `?page=${encodeURIComponent(page)}` : ""}`}
            className="absolute top-0 origin-top-left border-0 bg-fog"
            style={{ width, height: box.height / scale, transform: `scale(${scale})`, left: Math.max(0, (box.width - width * scale) / 2) }}
          />
        ) : state.kind === "waiting" ? (
          // A new record: nothing to show until its required fields are filled in.
          <p className="mx-auto max-w-[36ch] px-6 pt-24 text-center text-[0.95rem] leading-relaxed text-fog/70">The page appears here once the required fields are filled in. Next: {state.message}</p>
        ) : null}
      </div>
    </aside>
  );
}
