"use client";

/**
 * Add or change one redirect, or remove it. Checked in the browser with the same zod
 * schema first; the server checks again (no page at the old address, no chains) and
 * refuses a save if someone else saved in between (`version`).
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { redirectSchema, type Redirect } from "@/content/redirects/schema";
import { ConfirmProvider, useConfirm } from "@/features/admin-shell/components/confirm-dialog";
import { useFreshForm } from "@/features/admin-shell/components/use-fresh-form";
import { dangerButton, errorBox, inputClass, labelClass, primaryButton, secondaryButton, spinner, successBox } from "@/features/admin-shell/components/ui";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import type { ApiBody } from "@/server/utils/api-response";
import { CheckIcon } from "@/ui/icons";
import type { AdminRedirect } from "../redirects-admin.types";

const API = `${ADMIN_API}/redirects/`;

type Status = { kind: "idle" } | { kind: "busy" } | { kind: "failed"; message: string; conflict?: boolean } | { kind: "saved"; message: string };

export function RedirectForm(props: { initial: AdminRedirect | null; canEdit: boolean }) {
  const [formKey, finish] = useFreshForm();
  return (
    <ConfirmProvider>
      <Form key={formKey} {...props} finish={finish} />
    </ConfirmProvider>
  );
}

function Form({ initial, canEdit, finish }: { initial: AdminRedirect | null; canEdit: boolean; finish: () => void }) {
  const router = useRouter();
  const confirm = useConfirm();
  const [value, setValue] = useState<Redirect>(() => (initial ? { from: initial.from, to: initial.to, status: initial.status } : { from: "", to: "", status: 301 }));
  const [version, setVersion] = useState(initial?.version ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const busy = status.kind === "busy";
  const disabled = !canEdit || busy;

  const change = (field: keyof Redirect, v: string | number) => {
    setValue((r) => ({ ...r, [field]: v }));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => k !== field)));
    if (status.kind !== "busy") setStatus({ kind: "idle" });
  };

  async function send(url: string, method: string, body?: unknown): Promise<ApiBody<AdminRedirect> | null> {
    try {
      const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(30_000) });
      const reply = (await res.json()) as ApiBody<AdminRedirect>;
      if (!reply.ok && reply.error.code === "UNAUTHORIZED") window.location.assign(ADMIN_PATHS.login);
      return reply;
    } catch {
      setStatus({ kind: "failed", message: "Couldn't reach the server. Nothing was saved. Try again." });
      return null;
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !canEdit) return;
    // Old addresses always end in "/", as the proxy compares them.
    const typed = { ...value, from: value.from.trim() && !value.from.trim().endsWith("/") ? `${value.from.trim()}/` : value.from.trim(), to: value.to.trim() };
    setValue(typed);
    const local = redirectSchema.safeParse(typed);
    if (!local.success) {
      setErrors(issueFields(local.error));
      return setStatus({ kind: "failed", message: "Please fix the highlighted fields." });
    }
    setErrors({});
    setStatus({ kind: "busy" });
    const reply = initial ? await send(`${API}${initial.id}/`, "PUT", { redirect: local.data, version }) : await send(API, "POST", { redirect: local.data });
    if (!reply) return;
    if (!reply.ok) {
      if (reply.error.fields) setErrors(reply.error.fields);
      return setStatus({ kind: "failed", message: reply.error.message, conflict: reply.error.code === "CONFLICT" });
    }
    if (!initial) {
      finish();
      router.replace(`${ADMIN_PATHS.redirects}${reply.data!.id}/`);
      return;
    }
    setVersion(reply.data!.version);
    setStatus({ kind: "saved", message: "Saved. The website follows the change within about 15 seconds." });
    router.refresh();
  }

  async function remove() {
    if (!initial || busy) return;
    const yes = await confirm({
      title: "Remove this redirect?",
      text: `${initial.from} will no longer send visitors to ${initial.to}. It then answers like any other address (usually “not found”).`,
      confirmLabel: "Remove",
      danger: true,
    });
    if (!yes) return;
    setStatus({ kind: "busy" });
    const reply = await send(`${API}${initial.id}/`, "DELETE");
    if (!reply) return;
    if (!reply.ok) return setStatus({ kind: "failed", message: reply.error.message });
    router.replace(ADMIN_PATHS.redirects);
    router.refresh();
  }

  const field = (name: "from" | "to", label: string, hint: string, placeholder: string) => (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`r-${name}`} className={labelClass}>
        {label}
      </label>
      <input
        id={`r-${name}`}
        value={value[name]}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => change(name, e.target.value)}
        aria-invalid={Boolean(errors[name])}
        aria-describedby={`r-${name}-note`}
        className={`${inputClass(Boolean(errors[name]))} font-mono text-[0.92rem]`}
      />
      <p id={`r-${name}-note`} className={`text-[0.82rem] ${errors[name] ? "text-alert" : "text-moss"}`}>
        {errors[name] ?? hint}
      </p>
    </div>
  );

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-6">
      {!canEdit ? <p className="text-[0.9rem] text-moss">View only. Ask an admin if this needs changing.</p> : null}
      {field("from", "Old address", "An address on this site, like /old-page/ or /cars/old-name/. It must not be a published page; unpublish it first.", "/cars/old-name/")}
      {field("to", "New address", "A page on this site (/cars/new-name/) or a full web address (https://…). Not an address that is itself redirected.", "/cars/new-name/")}

      <fieldset className="flex flex-col gap-2">
        <legend className={`${labelClass} mb-1`}>Kind</legend>
        {([
          [301, "Moved for good (301)", "Search engines move the old address's ranking to the new one. Use this almost always."],
          [302, "For now (302)", "A short-term move: search engines keep the old address."],
        ] as const).map(([code, label, text]) => (
          <label key={code} className="flex cursor-pointer items-start gap-3 rounded-xl border border-ink/10 bg-fog/40 p-3 has-[:checked]:border-river/40 has-[:checked]:bg-river/5 has-[:disabled]:cursor-not-allowed">
            <input type="radio" name="status" checked={value.status === code} disabled={disabled} onChange={() => change("status", code)} className="mt-1 size-4 accent-river" />
            <span>
              <span className="block font-medium">{label}</span>
              <span className="block text-[0.85rem] text-moss">{text}</span>
            </span>
          </label>
        ))}
        {errors.status ? <p className="text-[0.85rem] text-alert">{errors.status}</p> : null}
      </fieldset>

      <div role="status" aria-live="polite" className="empty:hidden">
        {status.kind === "failed" ? (
          <div className={errorBox}>
            <p>{status.message}</p>
            {status.conflict ? (
              <button type="button" className="mt-2 font-semibold underline" onClick={() => window.location.reload()}>
                Reload (your unsaved changes will be lost)
              </button>
            ) : null}
          </div>
        ) : null}
        {status.kind === "saved" ? (
          <p className={`${successBox} flex items-center gap-2`}>
            <CheckIcon className="shrink-0" />
            {status.message}
          </p>
        ) : null}
      </div>

      {canEdit ? (
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={busy} className={primaryButton}>
            {busy ? <span aria-hidden="true" className={spinner} /> : null}
            {initial ? "Save" : "Add redirect"}
          </button>
          <Link href={ADMIN_PATHS.redirects} className={secondaryButton}>
            {initial ? "Back to the list" : "Cancel"}
          </Link>
          {initial ? (
            <button type="button" onClick={() => void remove()} disabled={busy} className={`${dangerButton} sm:ml-auto`}>
              Remove redirect
            </button>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}
