"use client";

/**
 * "Choose from gallery" and "Upload" for a photo field in an editor (MOVE_PLAN.md 13.1,
 * part B). Both end the same way: `onPick` gets the photo's address, description and
 * title. An upload from here asks for the description and title first (PhotoDetails),
 * and also goes into the gallery. A gallery photo already has its description.
 *
 * With `onPickMany` (a photo list, client request 26 Dec 2026) both take many at once: files are
 * chosen together, described on one screen and sent one after another, each handed over as it
 * arrives; in the gallery a click ticks a photo and one button adds them all.
 *
 * The picker has no <form> of its own: React passes events from a popup up to the
 * editor around it, so a submit here would save the page being edited.
 */
import * as Dialog from "@radix-ui/react-dialog";
import { useEffect, useRef, useState } from "react";
import { inputClass, primaryButton, secondaryButton, spinner } from "@/features/admin-shell/components/ui";
import type { ApiBody } from "@/server/utils/api-response";
import type { Paged } from "@/server/utils/list-query";
import { CrossIcon, PhotoIcon, UploadIcon } from "@/ui/icons";
import { MAX_PHOTOS_AT_ONCE, MEDIA_FILTER_LABELS, MEDIA_USED_ON, MEDIA_USED_ON_LABELS, parseUsedOn, PHOTO_ACCEPT, type MediaFilter, type MediaUsedOn } from "../media-admin.schema";
import type { AdminMedia } from "../media-admin.types";
import { MEDIA_API, uploadPhoto } from "../upload-photo";
import { PhotoDetails, type DescribedPhoto } from "./photo-details";

export type PickedPhoto = { url: string; alt: string; title: string };

const button = `${secondaryButton} h-10 px-4 text-[0.9rem]`;

type Props = {
  disabled?: boolean;
  /** How many more photos fit (with `onPickMany`); at most MAX_PHOTOS_AT_ONCE at a time. */
  room?: number;
} & ({ onPick: (photo: PickedPhoto) => void; onPickMany?: undefined } | { onPickMany: (photos: PickedPhoto[]) => void; onPick?: undefined });

type Failure = { photo: DescribedPhoto; message: string };

export function PhotoButtons({ onPick, onPickMany, disabled, room = Infinity }: Props) {
  const many = Boolean(onPickMany);
  const limit = many ? Math.min(room, MAX_PHOTOS_AT_ONCE) : 1;
  const [open, setOpen] = useState(false);
  // Photos sent so far, while an upload runs.
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const busy = progress !== null;
  // Refused photos, kept with their descriptions so they can be sent again.
  const [failures, setFailures] = useState<Failure[]>([]);
  const [error, setError] = useState("");
  // Chosen files waiting for their descriptions.
  const [staged, setStaged] = useState<File[] | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // An upload takes a while: use the field as it is when the upload ends, not when it started.
  const give = (photos: PickedPhoto[]) => (onPickMany ? onPickMany(photos) : photos[0] && onPick(photos[0]));
  const pick = useRef(give);
  useEffect(() => {
    pick.current = give;
  });

  async function upload(batch: DescribedPhoto[]) {
    setStaged(null);
    setFailures([]);
    // One after another, so they arrive in the order they were chosen.
    for (const [i, photo] of batch.entries()) {
      setProgress({ done: i, total: batch.length });
      const result = await uploadPhoto(photo.file, photo.text);
      if (result.ok) pick.current([{ url: result.media.url, alt: result.media.alt, title: result.media.title }]);
      else setFailures((current) => [...current, { photo, message: result.message }]);
    }
    setProgress(null);
  }

  function choose(files: File[]) {
    if (!files.length) return;
    setFailures([]);
    setError(files.length > limit ? `Only ${limit} more ${limit === 1 ? "photo fits" : "photos fit"} at once: the first ${limit} of ${files.length} were taken.` : "");
    setStaged(files.slice(0, limit));
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={disabled || busy} onClick={() => setOpen(true)} className={button}>
          <PhotoIcon /> Choose from gallery
        </button>
        <button type="button" disabled={disabled || busy} onClick={() => input.current?.click()} className={button}>
          {busy ? <span aria-hidden="true" className={spinner} /> : <UploadIcon />}
          {!progress ? "Upload" : progress.total > 1 ? `Uploading ${progress.done + 1} of ${progress.total}…` : "Uploading…"}
        </button>
        <input
          ref={input}
          type="file"
          accept={PHOTO_ACCEPT}
          multiple={many}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            choose(files);
          }}
        />
      </div>
      <p role="status" aria-live="polite" className="text-[0.85rem] break-all text-alert empty:hidden">
        {error}
      </p>
      {progress && progress.total > 1 ? <p className="text-[0.85rem] text-moss">Stay on this page until they are all here.</p> : null}
      {failures.length ? (
        <div role="alert" className="flex flex-col items-start gap-1.5 text-[0.85rem] text-alert">
          <ul className="flex flex-col gap-0.5">
            {failures.map((f, i) => (
              <li key={i} className="break-all">
                {f.photo.file.name}: {f.message}
              </li>
            ))}
          </ul>
          {!busy ? (
            <button type="button" onClick={() => void upload(failures.map((f) => f.photo))} className="font-medium text-river underline underline-offset-4">
              Try {failures.length === 1 ? "it" : `these ${failures.length}`} again
            </button>
          ) : null}
        </div>
      ) : null}

      <Dialog.Root open={staged !== null} onOpenChange={(on) => (on ? null : setStaged(null))}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[70] bg-river-deep/50 backdrop-blur-[2px] motion-safe:animate-[fade-in_0.2s_var(--ease-out-expo)]" />
          <Dialog.Content
            aria-describedby={undefined}
            // A click beside the box would lose every description typed so far: Cancel closes it.
            onInteractOutside={(e) => e.preventDefault()}
            onEscapeKeyDown={(e) => (staged && staged.length > 1 ? e.preventDefault() : null)}
            className="fixed top-1/2 left-1/2 z-[71] max-h-[calc(100dvh-2rem)] w-[min(40rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-ink/10 bg-white p-5 shadow-[0_30px_80px_-30px_rgb(8_44_41/0.55)] outline-none"
          >
            <Dialog.Title className="sr-only">{staged && staged.length > 1 ? "Describe the photos" : "Describe the photo"}</Dialog.Title>
            {staged ? <PhotoDetails files={staged} onSubmit={(photos) => void upload(photos)} onCancel={() => setStaged(null)} /> : null}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[70] bg-river-deep/50 backdrop-blur-[2px] motion-safe:animate-[fade-in_0.2s_var(--ease-out-expo)]" />
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed top-1/2 left-1/2 z-[71] flex h-[min(44rem,calc(100dvh-2rem))] w-[min(60rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl border border-ink/10 bg-white shadow-[0_30px_80px_-30px_rgb(8_44_41/0.55)] outline-none"
          >
            <div className="flex items-center justify-between gap-4 border-b border-ink/10 px-5 py-3">
              <Dialog.Title className="font-display text-[1.15rem] font-semibold">{many ? "Choose photos" : "Choose a photo"}</Dialog.Title>
              <Dialog.Close aria-label="Close" className="grid size-9 place-items-center rounded-lg text-moss hover:bg-ink/6 hover:text-ink">
                <CrossIcon />
              </Dialog.Close>
            </div>
            <Picker
              limit={limit}
              many={many}
              onPick={(photos) => {
                setOpen(false);
                setError("");
                pick.current(photos);
              }}
            />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}

const TABS: { id: MediaFilter | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "uploaded", label: MEDIA_FILTER_LABELS.uploaded },
  { id: "old_site", label: MEDIA_FILTER_LABELS.old_site },
];

type Result = { key: string; list: Paged<AdminMedia> | null; error: string };

/**
 * The gallery inside the popup: tabs, search and pages. Mounted only while it is open. `many`: a
 * click ticks a photo (kept while searching and turning pages), and the button below adds them in
 * the order they were ticked.
 */
function Picker({ onPick, many, limit }: { onPick: (photos: PickedPhoto[]) => void; many: boolean; limit: number }) {
  const [ticked, setTicked] = useState<PickedPhoto[]>([]);
  const choose = (photo: PickedPhoto) => {
    if (!many) return onPick([photo]);
    setTicked((current) => (current.some((p) => p.url === photo.url) ? current.filter((p) => p.url !== photo.url) : current.length < limit ? [...current, photo] : current));
  };
  const [status, setStatus] = useState<MediaFilter | "all">("all");
  const [usedOn, setUsedOn] = useState<MediaUsedOn | null>(null);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Result>({ key: "", list: null, error: "" });
  const key = new URLSearchParams({ status, on: usedOn ?? "", q: q.trim(), page: String(page), uses: "0" }).toString();

  useEffect(() => {
    const stop = new AbortController();
    // A short wait so typing in the search box doesn't ask the server on every letter.
    const wait = setTimeout(async () => {
      try {
        const res = await fetch(`${MEDIA_API}?${key}`, { signal: stop.signal });
        const reply = (await res.json()) as ApiBody<Paged<AdminMedia>>;
        setResult(reply.ok ? { key, list: reply.data!, error: "" } : { key, list: null, error: reply.error.message });
      } catch {
        if (!stop.signal.aborted) setResult({ key, list: null, error: "Couldn't reach the server. Close and try again." });
      }
    }, 250);
    return () => {
      clearTimeout(wait);
      stop.abort();
    };
  }, [key]);

  const loading = result.key !== key;
  const list = result.list;

  return (
    <>
      <div className="flex flex-col gap-3 px-5 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1 overflow-x-auto scrollbar-none">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={status === tab.id}
              onClick={() => {
                setStatus(tab.id);
                setPage(1);
              }}
              className={`shrink-0 rounded-xl px-3.5 py-2 text-[0.9rem] ${status === tab.id ? "bg-river font-medium text-cloud" : "text-moss hover:bg-ink/5 hover:text-ink"}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <select
          aria-label="Used on"
          value={usedOn ?? ""}
          onChange={(e) => {
            setUsedOn(parseUsedOn(e.target.value));
            setPage(1);
          }}
          className={`${inputClass()} h-10 py-0 text-[0.92rem] sm:ml-auto sm:w-56`}
        >
          <option value="">Used anywhere</option>
          {MEDIA_USED_ON.map((id) => (
            <option key={id} value={id}>
              Used on: {MEDIA_USED_ON_LABELS[id]}
            </option>
          ))}
        </select>
        <input
          type="search"
          aria-label="Search photos"
          placeholder="Name, description or title"
          value={q}
          maxLength={100}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.preventDefault();
          }}
          className={`${inputClass()} h-10 text-[0.92rem] sm:w-72`}
        />
      </div>

      <div aria-busy={loading} className={`min-h-0 flex-1 overflow-y-auto px-5 py-4 transition-opacity ${loading ? "opacity-50" : ""}`}>
        {result.error ? <p className="text-alert">{result.error}</p> : null}
        {!list && !result.error ? <p className="text-moss">Loading photos…</p> : null}
        {list && !list.items.length ? <p className="text-moss">No photos here{q.trim() ? " for that search" : ""}.</p> : null}
        {list?.items.length ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {list.items.map((m) => {
              const place = ticked.findIndex((p) => p.url === m.url);
              return (
              <li key={m.id}>
                <button
                  type="button"
                  aria-pressed={many ? place >= 0 : undefined}
                  disabled={many && place < 0 && ticked.length >= limit}
                  onClick={() => choose({ url: m.url, alt: m.alt, title: m.title })}
                  className={`relative block w-full overflow-clip rounded-xl border text-left hover:border-river focus-visible:outline-2 focus-visible:outline-mandarin disabled:opacity-50 ${place >= 0 ? "border-river ring-2 ring-river" : "border-ink/10"}`}
                >
                  {many ? (
                    <span aria-hidden="true" className={`absolute top-2 left-2 grid size-7 place-items-center rounded-full border-2 border-white text-[0.78rem] font-semibold tabular-nums shadow ${place >= 0 ? "bg-river text-white" : "bg-ink/25"}`}>
                      {place >= 0 ? place + 1 : ""}
                    </span>
                  ) : null}
                  {/* Already a small copy (thumbnailUrl). */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={m.thumbnail} alt={m.alt} loading="lazy" className="aspect-[4/3] w-full bg-fog object-cover" />
                  <span className="block truncate px-2.5 pt-1.5 text-[0.82rem]">{m.fileName}</span>
                  <span className={`block truncate px-2.5 pb-1.5 text-[0.75rem] ${m.alt ? "text-moss" : "text-alert"}`}>{m.alt || "No description yet"}</span>
                </button>
              </li>
              );
            })}
          </ul>
        ) : null}
      </div>

      {list && list.pageCount > 1 ? (
        <div className="flex items-center justify-between gap-3 border-t border-ink/10 px-5 py-3 text-[0.88rem] text-moss">
          <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className={button}>
            Newer
          </button>
          <span className="font-mono text-[0.8rem]">
            {page} / {list.pageCount}
          </span>
          <button type="button" disabled={page >= list.pageCount} onClick={() => setPage(page + 1)} className={button}>
            Older
          </button>
        </div>
      ) : null}
      {many ? (
        <div className="flex flex-wrap items-center gap-3 border-t border-ink/10 px-5 py-3">
          <button type="button" disabled={!ticked.length} onClick={() => onPick(ticked)} className={`${primaryButton} disabled:opacity-50`}>
            {ticked.length ? `Add ${ticked.length} ${ticked.length === 1 ? "photo" : "photos"}` : "Add photos"}
          </button>
          {ticked.length ? (
            <button type="button" onClick={() => setTicked([])} className={button}>
              Untick all
            </button>
          ) : null}
          <p role="status" className="text-[0.85rem] text-moss">
            {ticked.length >= limit ? `That's all that fit: ${limit}.` : "Click the photos you want, on as many pages as you like."}
          </p>
        </div>
      ) : null}
    </>
  );
}
