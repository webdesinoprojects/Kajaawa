"use client";

/**
 * Add photos to the gallery: choose them or drop them in, up to 20 at once. They are
 * sent one after another; a file that is refused is named with the reason and the
 * others still go (decision 10.30).
 */
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { errorBox, primaryButton, spinner, successBox } from "@/features/admin-shell/components/ui";
import { UploadIcon } from "@/ui/icons";
import { MAX_PHOTO_BYTES, MAX_PHOTOS_AT_ONCE, PHOTO_ACCEPT, PHOTO_TYPES_TEXT } from "../media-admin.schema";
import { uploadPhoto } from "../upload-photo";

type Failure = { fileName: string; message: string };
type State = { busy: { done: number; total: number } | null; added: number; failures: Failure[] };

export function UploadBox() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [{ busy, added, failures }, setState] = useState<State>({ busy: null, added: 0, failures: [] });

  async function send(files: File[]) {
    if (busy || !files.length) return;
    const batch = files.slice(0, MAX_PHOTOS_AT_ONCE);
    const tooMany: Failure[] = files.slice(MAX_PHOTOS_AT_ONCE).map((f) => ({ fileName: f.name, message: `Only ${MAX_PHOTOS_AT_ONCE} photos at once. Add this one next.` }));
    let state: State = { busy: { done: 0, total: batch.length }, added: 0, failures: tooMany };
    setState(state);
    for (const [i, file] of batch.entries()) {
      const result = await uploadPhoto(file);
      state = {
        busy: i + 1 < batch.length ? { done: i + 1, total: batch.length } : null,
        added: state.added + (result.ok ? 1 : 0),
        failures: result.ok ? state.failures : [...state.failures, result],
      };
      setState(state);
    }
    router.refresh();
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        void send([...e.dataTransfer.files]);
      }}
      className={`rounded-2xl border border-dashed p-5 transition-colors ${over ? "border-river bg-river/5" : "border-ink/20 bg-white"}`}
    >
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" disabled={Boolean(busy)} onClick={() => input.current?.click()} className={primaryButton}>
          {busy ? <span aria-hidden="true" className={spinner} /> : <UploadIcon />}
          {busy ? `Uploading ${busy.done + 1} of ${busy.total}…` : "Upload photos"}
        </button>
        <p className="text-[0.88rem] text-moss">
          Or drop them here. {PHOTO_TYPES_TEXT}, up to {MAX_PHOTO_BYTES / 1024 / 1024} MB each, {MAX_PHOTOS_AT_ONCE} at once.
        </p>
        <input
          ref={input}
          type="file"
          multiple
          accept={PHOTO_ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            void send([...(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
      </div>

      <div role="status" aria-live="polite" className="empty:hidden">
        {!busy && added ? <p className={`${successBox} mt-4`}>{added === 1 ? "1 photo added." : `${added} photos added.`}</p> : null}
        {failures.length ? (
          <div className={`${errorBox} mt-4`}>
            <p className="font-medium">{failures.length === 1 ? "1 file was not added:" : `${failures.length} files were not added:`}</p>
            <ul className="mt-1 list-disc pl-5">
              {failures.map((f, i) => (
                <li key={`${f.fileName}-${i}`} className="break-all">
                  {f.fileName}: {f.message}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}
