"use client";

/**
 * "Upload film" for a film address in an editor (24 Dec 2026): sends one MP4 or WebM and
 * gives its address to `onUpload`. The same limits are checked here first, to save sending
 * a file the server will refuse.
 */
import { useEffect, useRef, useState } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { secondaryButton, spinner } from "@/features/admin-shell/components/ui";
import type { ApiBody } from "@/server/utils/api-response";
import { UploadIcon } from "@/ui/icons";
import { FILM_ACCEPT, FILM_TOO_BIG, MAX_FILM_BYTES } from "../media-admin.schema";
import { MEDIA_API } from "../upload-photo";

export function FilmButton({ onUpload, disabled }: { onUpload: (url: string) => void; disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  // An upload takes a while: use the field as it is when the upload ends, not when it started.
  const done = useRef(onUpload);
  useEffect(() => {
    done.current = onUpload;
  });

  async function upload(file: File) {
    if (file.size > MAX_FILM_BYTES) return setError(FILM_TOO_BIG);
    setError("");
    setBusy(true);
    const form = new FormData();
    form.append("file", file);
    try {
      const res = await fetch(`${MEDIA_API}film/`, { method: "POST", body: form, signal: AbortSignal.timeout(180_000) });
      const reply = (await res.json()) as ApiBody<{ url: string }>;
      if (reply.ok) done.current(reply.data!.url);
      else {
        if (reply.error.code === "UNAUTHORIZED") window.location.assign(ADMIN_PATHS.login);
        setError(reply.error.message);
      }
    } catch {
      setError("Couldn't upload the film. Check the connection and try again.");
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <button type="button" disabled={disabled || busy} onClick={() => input.current?.click()} className={`${secondaryButton} h-10 self-start px-4 text-[0.9rem]`}>
        {busy ? <span aria-hidden="true" className={spinner} /> : <UploadIcon />}
        {busy ? "Uploading…" : "Upload film"}
      </button>
      <input
        ref={input}
        type="file"
        accept={FILM_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void upload(file);
        }}
      />
      <p role="status" aria-live="polite" className="text-[0.85rem] text-alert empty:hidden">
        {error}
      </p>
    </div>
  );
}
