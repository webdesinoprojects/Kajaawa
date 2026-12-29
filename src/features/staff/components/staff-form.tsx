"use client";

/**
 * Add or edit a staff member: name, email (fixed after creation: it's the login),
 * role, and what they can open. Same zod rules as the server.
 *
 * Add: POST <ADMIN_API>/staff/ → shows the temporary password once.
 * Edit: PATCH <ADMIN_API>/staff/:id/ with only the changed fields.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { useFreshForm } from "@/features/admin-shell/components/use-fresh-form";
import { errorBox, inputClass, labelClass, primaryButton, secondaryButton, spinner, successBox } from "@/features/admin-shell/components/ui";
import type { ApiBody } from "@/server/utils/api-response";
import { CheckIcon } from "@/ui/icons";
import { createStaffSchema, staffFieldErrors, updateStaffSchema, type StaffField } from "../staff.schema";
import type { StaffMember, TemporaryPasswordReply } from "../staff.types";
import { PermissionPicker, type PickerSection } from "./permission-picker";
import { TemporaryPassword } from "./temporary-password";
import { ADMIN_API } from "@/config/admin";

type Role = "admin" | "staff";
type Errors = Partial<Record<StaffField | "form", string>>;
type Values = { name: string; email: string; role: Role; permissions: string[] };
type Status = { kind: "idle" } | { kind: "saving" } | { kind: "failed"; message: string } | { kind: "saved"; message: string };

const ROLE_CHOICES: { id: Role; title: string; text: string }[] = [
  { id: "staff", title: "Staff", text: "Only the sections you tick below." },
  { id: "admin", title: "Admin", text: "Everything, including adding and editing staff." },
];

const TIMEOUT_MS = 20_000;

type Props = { sections: PickerSection[]; member?: StaffMember };

export function StaffForm(props: Props) {
  const [formKey, finish] = useFreshForm();
  return <Form key={formKey} {...props} finish={finish} />;
}

function Form({ sections, member, finish }: Props & { finish: () => void }) {
  const uid = useId();
  const router = useRouter();
  const editing = Boolean(member);
  const initial: Values = member
    ? { name: member.name, email: member.email, role: member.role, permissions: member.permissions }
    : { name: "", email: "", role: "staff", permissions: [] };

  const [values, setValues] = useState<Values>(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [created, setCreated] = useState<TemporaryPasswordReply | null>(null);

  const update = <K extends keyof Values>(key: K, value: Values[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key as StaffField] || errors.form) setErrors((e) => ({ ...e, [key]: undefined, form: undefined }));
    if (status.kind !== "saving") setStatus({ kind: "idle" });
  };

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (status.kind === "saving") return;

    let body: Record<string, unknown>;
    if (editing && member) {
      body = {};
      if (values.name.trim() !== member.name) body.name = values.name;
      if (values.role !== member.role) body.role = values.role;
      if (values.role === "staff" && !samePermissions(values.permissions, member.permissions)) body.permissions = values.permissions;
      if (!Object.keys(body).length) {
        setStatus({ kind: "saved", message: "Nothing to save: no changes." });
        return;
      }
      const local = updateStaffSchema.safeParse(body);
      if (!local.success) return showErrors(staffFieldErrors(local.error));
    } else {
      body = { ...values, permissions: values.role === "admin" ? [] : values.permissions };
      const local = createStaffSchema.safeParse(body);
      if (!local.success) return showErrors(staffFieldErrors(local.error));
    }

    setErrors({});
    setStatus({ kind: "saving" });
    let reply: ApiBody<StaffMember | TemporaryPasswordReply>;
    try {
      const res = await fetch(editing && member ? `${ADMIN_API}/staff/${member.id}/` : `${ADMIN_API}/staff/`, {
        method: editing ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      reply = (await res.json()) as ApiBody<StaffMember | TemporaryPasswordReply>;
    } catch {
      setStatus({ kind: "failed", message: "Couldn't reach the server. Nothing was saved. Try again." });
      return;
    }

    if (!reply.ok) {
      if (reply.error.code === "UNAUTHORIZED") {
        window.location.assign(ADMIN_PATHS.login);
        return;
      }
      showErrors((reply.error.fields ?? {}) as Errors, reply.error.message);
      return;
    }
    if (editing) {
      setStatus({ kind: "saved", message: "Saved." });
      router.refresh();
    } else {
      setCreated(reply.data as TemporaryPasswordReply);
      finish(); // the password isn't shown again on the next visit
      setStatus({ kind: "idle" });
    }
  };

  function showErrors(found: Errors, message = "Please check the highlighted fields.") {
    setErrors(found);
    setStatus({ kind: "failed", message: found.form ?? message });
    const first = (["name", "email", "role", "permissions"] as const).find((f) => found[f]);
    if (first) document.getElementById(`${uid}-${first}`)?.focus();
  }

  // After adding: show the temporary password once, then where to go next.
  if (created) {
    return (
      <div className="flex flex-col gap-6">
        <TemporaryPassword name={created.staff.name} email={created.staff.email} password={created.temporaryPassword} title={`${created.staff.name} has been added`} />
        <div className="flex flex-wrap gap-3">
          <Link href={`${ADMIN_PATHS.staff}${created.staff.id}/`} className={secondaryButton}>
            Open their page
          </Link>
          <button
            type="button"
            className={secondaryButton}
            onClick={() => {
              setCreated(null);
              setValues({ name: "", email: "", role: "staff", permissions: [] });
            }}
          >
            Add someone else
          </button>
          <Link href={ADMIN_PATHS.staff} className={primaryButton}>
            Back to staff
          </Link>
        </div>
      </div>
    );
  }

  const isSelf = Boolean(member?.isYou);
  const saving = status.kind === "saving";

  return (
    <form noValidate onSubmit={onSubmit} aria-describedby={`${uid}-status`} className="flex flex-col gap-7">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id={`${uid}-name`} label="Name" error={errors.name}>
          <input
            id={`${uid}-name`}
            value={values.name}
            onChange={(e) => update("name", e.target.value)}
            autoComplete="off"
            disabled={saving}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? `${uid}-name-error` : undefined}
            className={inputClass(Boolean(errors.name))}
          />
        </Field>
        <Field id={`${uid}-email`} label="Email (their login)" error={errors.email} hint={editing ? "Can't be changed. Add a new person for a new email." : undefined}>
          <input
            id={`${uid}-email`}
            type="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            autoComplete="off"
            value={values.email}
            onChange={(e) => update("email", e.target.value)}
            disabled={saving || editing}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? `${uid}-email-error` : editing ? `${uid}-email-hint` : undefined}
            className={inputClass(Boolean(errors.email))}
          />
        </Field>
      </div>

      <fieldset disabled={saving || isSelf} className="flex flex-col gap-2">
        <legend id={`${uid}-role`} className={`${labelClass} mb-2`}>
          Role
        </legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {ROLE_CHOICES.map((choice) => {
            const checked = values.role === choice.id;
            return (
              <label
                key={choice.id}
                className={`relative flex cursor-pointer gap-3 rounded-xl border p-4 transition-[border-color,box-shadow] has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-70 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-mandarin ${
                  checked ? "border-river shadow-[0_0_0_1px_var(--color-river)]" : "border-ink/15 hover:border-ink/30"
                }`}
              >
                <input type="radio" name="role" value={choice.id} checked={checked} onChange={() => update("role", choice.id)} className="sr-only" />
                <span aria-hidden="true" className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border ${checked ? "border-river bg-river text-jade" : "border-ink/25"}`}>
                  {checked ? <span className="size-2 rounded-full bg-jade" /> : null}
                </span>
                <span>
                  <span className="block font-medium">{choice.title}</span>
                  <span className="block text-[0.85rem] text-moss">{choice.text}</span>
                </span>
              </label>
            );
          })}
        </div>
        {isSelf ? <p className="text-[0.85rem] text-moss">You can&apos;t change your own role. Another admin can.</p> : null}
      </fieldset>

      <div className="flex flex-col gap-2">
        <p className={labelClass}>What they can open</p>
        {values.role === "admin" ? (
          <p className="flex items-center gap-2 rounded-xl border border-ink/10 bg-fog px-4 py-3.5 text-[0.92rem] text-moss">
            <CheckIcon className="text-river" />
            Admins can open every section and manage staff.
          </p>
        ) : (
          <>
            <p className="text-[0.85rem] text-moss">Edit own: they can see everything in the section and add new items, but change only the items they added.</p>
            <PermissionPicker sections={sections} value={values.permissions} onChange={(p) => update("permissions", p)} disabled={saving} />
            {errors.permissions ? <p className="text-[0.85rem] text-alert">{errors.permissions}</p> : null}
            {!values.permissions.length ? <p className="text-[0.85rem] text-moss">With no access ticked, they&apos;ll only see their dashboard and account.</p> : null}
          </>
        )}
      </div>

      <div id={`${uid}-status`} role="status" aria-live="polite" className="empty:hidden">
        {status.kind === "failed" ? <p className={errorBox}>{status.message}</p> : null}
        {status.kind === "saved" ? (
          <p className={`${successBox} flex items-center gap-2`}>
            <CheckIcon className="shrink-0" />
            {status.message}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-ink/10 pt-6">
        <button type="submit" disabled={saving} className={primaryButton}>
          {saving ? <span aria-hidden="true" className={spinner} /> : null}
          {saving ? "Saving…" : editing ? "Save changes" : "Add and create password"}
        </button>
        <Link href={ADMIN_PATHS.staff} className={secondaryButton}>
          {editing ? "Back to staff" : "Cancel"}
        </Link>
        {!editing ? <p className="text-[0.85rem] text-moss">A temporary password is made for them; you&apos;ll see it once.</p> : null}
      </div>
    </form>
  );
}

function Field({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-[0.85rem] text-alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[0.82rem] text-moss">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function samePermissions(a: string[], b: string[]): boolean {
  const sa = new Set(a);
  const sb = new Set(b);
  return sa.size === sb.size && [...sa].every((p) => sb.has(p));
}
