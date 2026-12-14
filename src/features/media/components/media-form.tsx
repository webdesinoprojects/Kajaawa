"use client";

/**
 * A photo's name, description (alt text, required) and title, and deleting it. Saving
 * is refused if someone else saved in between (`version`); deleting is refused while it
 * is used.
 */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { ConfirmProvider, useConfirm } from "@/features/admin-shell/components/confirm-dialog";
import { dangerButton, errorBox, inputClass, labelClass, primaryButton, spinner, successBox } from "@/features/admin-shell/components/ui";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import type { ApiBody } from "@/server/utils/api-response";
import { ALT_HINT, ALT_MAX, saveMediaSchema, TITLE_HINT, TITLE_MAX } from "../media-admin.schema";
import type { AdminMediaDetail } from "../media-admin.types";
import { MEDIA_API } from "../upload-photo";

type Status = { kind: "idle" } | { kind: "busy" } | { kind: "failed"; message: string } | { kind: "saved" };

export function MediaForm(props: { initial: AdminMediaDetail; canEdit: boolean }) {
  return (
    <ConfirmProvider>
      <Form {...props} />
    </ConfirmProvider>
  );
}

function Form({ initial, canEdit }: { initial: AdminMediaDetail; canEdit: boolean }) {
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
  const deletable = initial.kind === "upload" && initial.uses.length === 0;

  async function send(method: string, body?: unknown): Promise<ApiBody<AdminMediaDetail> | null> {
    try {
      const res = await fetch(`${MEDIA_API}${initial.id}/`, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(90_000) });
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
    const yes = await confirm({ title: "Delete this photo for good?", text: `“${initial.fileName}” is removed from the gallery and from Cloudinary. This can't be undone.`, confirmLabel: "Delete", danger: true });
    if (!yes) return;
    setStatus({ kind: "busy" });
    const reply = await send("DELETE");
    if (!reply) return;
    if (!reply.ok) {
      router.refresh();
      return setStatus({ kind: "failed", message: reply.error.message });
    }
    router.replace(ADMIN_PATHS.gallery);
    router.refresh();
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
      {!canEdit ? <p className="text-[0.9rem] text-moss">View only. Ask an admin for Gallery edit access to rename or delete photos.</p> : null}
      {field("fileName", "Name", "Shown in the gallery and used by its search.", fileName, setFileName)}
      {!initial.alt ? <p className={errorBox}>This photo has no description yet. Search engines and screen readers can&apos;t tell what it shows. Add one below.</p> : null}
      {field("alt", "Description (alt text)", `${ALT_HINT} Every page using this photo shows it, unless that page wrote its own.`, alt, setAlt, ALT_MAX)}
      {field("title", "Title (optional)", TITLE_HINT, title, setTitle, TITLE_MAX)}

      <div role="status" aria-live="polite" className="empty:hidden">
        {status.kind === "failed" ? <p className={errorBox}>{status.message}</p> : null}
        {status.kind === "saved" ? <p className={successBox}>Saved.</p> : null}
      </div>

      {canEdit ? (
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={busy} className={primaryButton}>
            {busy ? <span aria-hidden="true" className={spinner} /> : null}
            Save
          </button>
          {deletable ? (
            <button type="button" onClick={() => void remove()} disabled={busy} className={`${dangerButton} sm:ml-auto`}>
              Delete photo
            </button>
          ) : (
            <p className="text-[0.85rem] text-moss sm:ml-auto">{initial.kind === "old_site" ? "Old site photos can't be deleted." : "Can't be deleted while it is used."}</p>
          )}
        </div>
      ) : null}
    </form>
  );
}
