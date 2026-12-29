"use client";

/**
 * A photo's name, description (alt text, required) and title, replacing its picture at the
 * same address (21 Dec 2026), and deleting it. Saving is refused if someone else saved in
 * between (`version`). Only the role admin deletes, any photo, used ones after a warning that
 * names the places (29 Dec 2026).
 */
import { isUploadPath } from "@/ui/upload-photos";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { ConfirmProvider, useConfirm } from "@/features/admin-shell/components/confirm-dialog";
import { dangerButton, errorBox, inputClass, labelClass, primaryButton, secondaryButton, spinner, successBox } from "@/features/admin-shell/components/ui";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import type { ApiBody } from "@/server/utils/api-response";
import { ALT_HINT, ALT_MAX, GALLERY_ACCEPT, GALLERY_WEBP_ONLY, looksWebp, MAX_PHOTO_BYTES, saveMediaSchema, TITLE_HINT, TITLE_MAX } from "../media-admin.schema";
import type { AdminMediaDetail } from "../media-admin.types";
import { MEDIA_API } from "../upload-photo";

type Status = { kind: "idle" } | { kind: "busy" } | { kind: "failed"; message: string } | { kind: "saved" } | { kind: "replaced" };

export function MediaForm(props: { initial: AdminMediaDetail; canEdit: boolean; canDelete: boolean }) {
  return (
    <ConfirmProvider>
      <Form {...props} />
    </ConfirmProvider>
  );
}

function Form({ initial, canEdit, canDelete }: { initial: AdminMediaDetail; canEdit: boolean; canDelete: boolean }) {
  const router = useRouter();
  const confirm = useConfirm();
  const [fileName, setFileName] = useState(initial.fileName);
  const [alt, setAlt] = useState(initial.alt);
  const [title, setTitle] = useState(initial.title);
  const [version, setVersion] = useState(initial.version);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const busy = status.kind === "busy";
  const disabled = !canEdit || busy;
  const replaceable = isUploadPath(initial.url);
  // The few old files outside the uploads folders are part of the site's code.
  const deletable = canDelete && replaceable;
  const picker = useRef<HTMLInputElement>(null);

  async function send(method: string, body?: unknown, query = ""): Promise<ApiBody<AdminMediaDetail> | null> {
    try {
      const res = await fetch(`${MEDIA_API}${initial.id}/${query}`, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(90_000) });
      const reply = (await res.json()) as ApiBody<AdminMediaDetail>;
      if (!reply.ok && reply.error.code === "UNAUTHORIZED") window.location.assign(ADMIN_PATHS.login);
      return reply;
    } catch {
      setStatus({ kind: "failed", message: "Couldn't reach the server. Try again." });
      return null;
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (disabled) return;
    const local = saveMediaSchema.safeParse({ fileName, alt, title, version });
    if (!local.success) {
      setErrors(issueFields(local.error));
      return setStatus({ kind: "failed", message: "Please fix the highlighted fields." });
    }
    setErrors({});
    setStatus({ kind: "busy" });
    const reply = await send("PATCH", local.data);
    if (!reply) return;
    if (!reply.ok) {
      if (reply.error.fields) setErrors(reply.error.fields);
      return setStatus({ kind: "failed", message: reply.error.message });
    }
    setVersion(reply.data!.version);
    setFileName(reply.data!.fileName);
    setAlt(reply.data!.alt);
    setTitle(reply.data!.title);
    setStatus({ kind: "saved" });
    router.refresh();
  }

  async function remove() {
    if (busy) return;
    const uses = initial.uses;
    const named = uses.slice(0, 5).map((u) => u.label).join(", ") + (uses.length > 5 ? ` and ${uses.length - 5} more` : "");
    const warning = uses.length
      ? ` It is still used in ${uses.length === 1 ? "1 place" : `${uses.length} places`}: ${named}. The photo will be missing there until you choose another one. To swap the picture, use “Replace photo” instead.`
      : initial.kind === "old_site"
        ? " Nothing saved in the admin uses it, but the site's own design still may."
        : "";
    const yes = await confirm({ title: uses.length ? "This photo is in use. Delete it anyway?" : "Delete this photo for good?", text: `“${initial.fileName}” is removed from the gallery and from the server. This can't be undone.${warning}`, confirmLabel: uses.length ? "Delete anyway" : "Delete", danger: true });
    if (!yes) return;
    setStatus({ kind: "busy" });
    const reply = await send("DELETE", undefined, uses.length ? "?used=1" : "");
    if (!reply) return;
    if (!reply.ok) {
      router.refresh();
      return setStatus({ kind: "failed", message: reply.error.message });
    }
    router.replace(ADMIN_PATHS.gallery);
    router.refresh();
  }

  /** Puts a new picture (WebP) at this photo's address; the address stays the same. */
  async function replace(file: File) {
    if (busy) return;
    if (!looksWebp(file)) return setStatus({ kind: "failed", message: GALLERY_WEBP_ONLY });
    if (file.size > MAX_PHOTO_BYTES) return setStatus({ kind: "failed", message: `Over ${MAX_PHOTO_BYTES / 1024 / 1024} MB. Make the photo smaller and try again.` });
    const uses = initial.uses.length;
    const yes = await confirm({
      title: "Replace this photo?",
      text: `“${file.name}” takes the place of “${initial.fileName}”${uses ? ` on the ${uses === 1 ? "page" : `${uses} places`} using it` : ""}. Its address stays the same: ${initial.url}. Its smaller copies are made again (cropped from the middle if the shape differs). The previous picture is kept on the server, so this can be undone.`,
      confirmLabel: "Replace photo",
    });
    if (!yes) return;
    setStatus({ kind: "busy" });
    const form = new FormData();
    form.append("file", file);
    try {
      const res = await fetch(`${MEDIA_API}${initial.id}/replace/`, { method: "POST", body: form, signal: AbortSignal.timeout(120_000) });
      const reply = (await res.json()) as ApiBody<AdminMediaDetail>;
      if (!reply.ok) {
        if (reply.error.code === "UNAUTHORIZED") window.location.assign(ADMIN_PATHS.login);
        return setStatus({ kind: "failed", message: reply.error.message });
      }
      setVersion(reply.data!.version);
      setStatus({ kind: "replaced" });
      router.refresh();
    } catch {
      setStatus({ kind: "failed", message: "Couldn't reach the server. Try again." });
    }
  }

  const field = (name: "fileName" | "alt" | "title", label: string, hint: string, value: string, set: (v: string) => void, max = 200) => (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`m-${name}`} className={labelClass}>
        {label}
      </label>
      <input
        id={`m-${name}`}
        value={value}
        maxLength={max}
        disabled={disabled}
        onChange={(e) => {
          set(e.target.value);
          setErrors((current) => Object.fromEntries(Object.entries(current).filter(([k]) => k !== name)));
          setStatus({ kind: "idle" });
        }}
        aria-invalid={Boolean(errors[name])}
        aria-describedby={`m-${name}-note`}
        className={inputClass(Boolean(errors[name]))}
      />
      <p id={`m-${name}-note`} className={`text-[0.82rem] ${errors[name] ? "text-alert" : "text-moss"}`}>
        {errors[name] ?? hint}
      </p>
    </div>
  );

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-5">
      {!canEdit ? <p className="text-[0.9rem] text-moss">View only. Ask an admin if this photo needs changing.</p> : null}
      {field("fileName", "Name", "Shown in the gallery and used by its search.", fileName, setFileName)}
      {!initial.alt ? <p className={errorBox}>This photo has no description yet. Search engines and screen readers can&apos;t tell what it shows. Add one below.</p> : null}
      {field("alt", "Description (alt text)", `${ALT_HINT} Every page using this photo shows it, unless that page wrote its own.`, alt, setAlt, ALT_MAX)}
      {field("title", "Title (optional)", TITLE_HINT, title, setTitle, TITLE_MAX)}

      <div role="status" aria-live="polite" className="empty:hidden">
        {status.kind === "failed" ? <p className={errorBox}>{status.message}</p> : null}
        {status.kind === "saved" ? <p className={successBox}>Saved.</p> : null}
        {status.kind === "replaced" ? (
          <p className={successBox}>Photo replaced. Its address is the same; every page using it shows the new picture. Visitors who saw it before may see the old one until their browser checks again.</p>
        ) : null}
      </div>

      {canEdit ? (
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={busy} className={primaryButton}>
            {busy ? <span aria-hidden="true" className={spinner} /> : null}
            Save
          </button>
          {replaceable ? (
            <>
              <button type="button" onClick={() => picker.current?.click()} disabled={busy} className={secondaryButton} aria-describedby="m-replace-note">
                Replace photo
              </button>
              <input
                ref={picker}
                type="file"
                accept={GALLERY_ACCEPT}
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void replace(file);
                }}
              />
            </>
          ) : null}
          {deletable ? (
            <button type="button" onClick={() => void remove()} disabled={busy} className={`${dangerButton} sm:ml-auto`}>
              Delete photo
            </button>
          ) : (
            <p className="text-[0.85rem] text-moss sm:ml-auto">{canDelete ? "Part of the site's design, so it can't be deleted here." : "Only an admin can delete photos."}</p>
          )}
        </div>
      ) : null}
      {canEdit && replaceable ? (
        <p id="m-replace-note" className="text-[0.82rem] text-moss">
          Replace photo: choose a new picture (WebP) to show at this same address, on every page that uses it. The address never changes, so links and Google keep working.
        </p>
      ) : null}
    </form>
  );
}
