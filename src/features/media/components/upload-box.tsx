"use client";

/**
 * Add photos to the gallery (WebP only, 20 Dec 2026): choose them or drop them in, up to 100 at once, then give
 * each a description (required) and a title (PhotoDetails). They are sent one after
 * another; a file that is refused is named with the reason and the others still go
 * (decision 10.30).
 */
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { errorBox, primaryButton, spinner, successBox } from "@/features/admin-shell/components/ui";
import { UploadIcon } from "@/ui/icons";
import { GALLERY_ACCEPT, GALLERY_TYPES_TEXT, GALLERY_WEBP_ONLY, looksWebp, MAX_PHOTO_BYTES, MAX_PHOTOS_AT_ONCE } from "../media-admin.schema";
import { uploadPhoto } from "../upload-photo";
import { PhotoDetails, type DescribedPhoto } from "./photo-details";

type Failure = { fileName: string; message: string };
type State = { busy: { done: number; total: number } | null; added: number; failures: Failure[] };

export function UploadBox() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [{ busy, added, failures }, setState] = useState<State>({ busy: null, added: 0, failures: [] });
  // Chosen photos waiting for their descriptions; `skipped`: the ones over the limit.
  const [staged, setStaged] = useState<{ files: File[]; skipped: Failure[] } | null>(null);

  function choose(files: File[]) {
    if (busy || staged || !files.length) return;
    // WebP only here (client request, 20 Dec 2026): any other file is named and left out at once.
    const notWebp: Failure[] = files.filter((f) => !looksWebp(f)).map((f) => ({ fileName: f.name, message: GALLERY_WEBP_ONLY }));
    const webp = files.filter(looksWebp);
    const skipped: Failure[] = [...notWebp, ...webp.slice(MAX_PHOTOS_AT_ONCE).map((f) => ({ fileName: f.name, message: `Only ${MAX_PHOTOS_AT_ONCE} photos at once. Add this one next.` }))];
    setState({ busy: null, added: 0, failures: webp.length ? [] : skipped });
    if (webp.length) setStaged({ files: webp.slice(0, MAX_PHOTOS_AT_ONCE), skipped });
  }

  async function send(batch: DescribedPhoto[], skipped: Failure[]) {
    setStaged(null);
    let state: State = { busy: { done: 0, total: batch.length }, added: 0, failures: skipped };
    setState(state);
    for (const [i, { file, text }] of batch.entries()) {
      const result = await uploadPhoto(file, text, { webpOnly: true });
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
        choose([...e.dataTransfer.files]);
      }}
      className={`rounded-2xl border border-dashed p-5 transition-colors ${over ? "border-river bg-river/5" : "border-ink/20 bg-white"}`}
    >
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" disabled={Boolean(busy) || Boolean(staged)} onClick={() => input.current?.click()} className={primaryButton}>
          {busy ? <span aria-hidden="true" className={spinner} /> : <UploadIcon />}
          {busy ? `Uploading ${busy.done + 1} of ${busy.total}…` : "Upload photos"}
        </button>
        <p className="text-[0.88rem] text-moss">
          Or drop them here. {GALLERY_TYPES_TEXT}, up to {MAX_PHOTO_BYTES / 1024 / 1024} MB each, {MAX_PHOTOS_AT_ONCE} at once. Each needs a description.
        </p>
        <input
          ref={input}
          type="file"
          multiple
          accept={GALLERY_ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            choose([...(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
      </div>

      {staged ? (
        <div className="mt-5 border-t border-ink/10 pt-5">
          <PhotoDetails files={staged.files} onSubmit={(photos) => void send(photos, staged.skipped)} onCancel={() => setStaged(null)} />
        </div>
      ) : null}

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
