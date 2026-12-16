"use client";

/**
 * Change your own password. Same zod rules as the server, live hints for the new
 * password, show/hide on each field. Posts to <ADMIN_API>/account/password/.
 *
 * When the change was required (first login or a reset by an admin), it opens the
 * dashboard afterwards. Otherwise it stays here and confirms.
 */
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import type { ApiBody } from "@/server/utils/api-response";
import { CheckIcon, EyeIcon, EyeOffIcon } from "@/ui/icons";
import { authFieldErrors, changePasswordSchema, PASSWORD_LIMITS, type ChangePasswordField } from "../auth.schema";
import { ADMIN_API } from "@/config/admin";

type Errors = Partial<Record<ChangePasswordField, string>>;
type Status =
  | { kind: "idle" }
  | { kind: "submitting" }
  | { kind: "failed"; message: string }
  | { kind: "done"; message: string }
  | { kind: "leaving" };
type Reply = { otherSessionsEnded: number; wasRequired: boolean; redirectTo: string };

const FIELDS: ChangePasswordField[] = ["currentPassword", "newPassword", "confirmPassword"];
const TIMEOUT_MS = 20_000;

export function ChangePasswordForm({ email, required }: { email: string; required: boolean }) {
  const uid = useId();
  const router = useRouter();
  const [values, setValues] = useState<Record<ChangePasswordField, string>>({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const set = (field: ChangePasswordField) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setValues((v) => ({ ...v, [field]: value }));
    if (errors[field]) setErrors((er) => ({ ...er, [field]: undefined }));
    if (status.kind === "failed" || status.kind === "done") setStatus({ kind: "idle" });
  };

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (status.kind === "submitting" || status.kind === "leaving") return;
    const form = e.currentTarget;

    const local = changePasswordSchema.safeParse(values);
    if (!local.success) {
      const found = authFieldErrors<ChangePasswordField>(local.error);
      setErrors(found);
      setStatus({ kind: "idle" });
      focusFirst(form, found);
      return;
    }

    setErrors({});
    setStatus({ kind: "submitting" });
    let body: ApiBody<Reply>;
    try {
      const res = await fetch(`${ADMIN_API}/account/password/`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(values),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      body = (await res.json()) as ApiBody<Reply>;
    } catch {
      setStatus({ kind: "failed", message: "Couldn't reach the server. Your password hasn't changed. Try again." });
      return;
    }

    if (body.ok && body.data) {
      setValues({ currentPassword: "", newPassword: "", confirmPassword: "" });
      if (body.data.wasRequired) {
        setStatus({ kind: "leaving" });
        window.location.assign(body.data.redirectTo);
        return;
      }
      // Re-read the details beside the form ("Password changed" date).
      router.refresh();
      const others = body.data.otherSessionsEnded;
      setStatus({
        kind: "done",
        message: others ? `Password changed. You were logged out on ${others} other ${others === 1 ? "device" : "devices"}.` : "Password changed.",
      });
      return;
    }
    if (!body.ok) {
      if (body.error.code === "UNAUTHORIZED") {
        window.location.assign(ADMIN_PATHS.login);
        return;
      }
      const found = (body.error.fields ?? {}) as Errors;
      setErrors(found);
      setStatus({ kind: "failed", message: body.error.message });
      focusFirst(form, found);
    }
  };

  const busy = status.kind === "submitting" || status.kind === "leaving";
  const next = values.newPassword;
  const hints = [
    { ok: next.length >= PASSWORD_LIMITS.min && next.length <= PASSWORD_LIMITS.max, text: `At least ${PASSWORD_LIMITS.min} characters` },
    { ok: next.length > 0 && next.trim().length === next.length, text: "No space at the start or end" },
    { ok: next.length > 0 && next !== values.currentPassword, text: "Different from your current password" },
  ];
  const matches = values.confirmPassword.length > 0 && values.confirmPassword === next;

  return (
    // method="post": keeps the passwords out of the address bar if sent before the script is ready.
    <form method="post" noValidate onSubmit={onSubmit} aria-describedby={`${uid}-status`} className="flex flex-col gap-5">
      {/* Lets password managers save the new password under the right account. */}
      <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />

      <PasswordField
        id={`${uid}-current`}
        name="currentPassword"
        label={required ? "Temporary password" : "Current password"}
        autoComplete="current-password"
        value={values.currentPassword}
        onChange={set("currentPassword")}
        error={errors.currentPassword}
        disabled={busy}
      />

      <div className="flex flex-col gap-2">
        <PasswordField
          id={`${uid}-new`}
          name="newPassword"
          label="New password"
          autoComplete="new-password"
          value={values.newPassword}
          onChange={set("newPassword")}
          error={errors.newPassword}
          disabled={busy}
          describedBy={`${uid}-hints`}
        />
        <ul id={`${uid}-hints`} className="flex flex-col gap-1 text-[0.85rem]">
          {hints.map((h) => (
            <li key={h.text} className={`flex items-center gap-2 transition-colors ${h.ok ? "text-river" : "text-moss"}`}>
              <span
                aria-hidden="true"
                className={`grid size-4 place-items-center rounded-full text-[0.6rem] transition-colors ${h.ok ? "bg-mandarin text-ink" : "border border-ink/20"}`}
              >
                {h.ok ? <CheckIcon /> : null}
              </span>
              {h.text}
              <span className="sr-only">{h.ok ? "(done)" : "(not yet)"}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-2">
        <PasswordField
          id={`${uid}-confirm`}
          name="confirmPassword"
          label="New password again"
          autoComplete="new-password"
          value={values.confirmPassword}
          onChange={set("confirmPassword")}
          error={errors.confirmPassword}
          disabled={busy}
        />
        {values.confirmPassword && !errors.confirmPassword ? (
          <p className={`text-[0.85rem] ${matches ? "text-river" : "text-moss"}`}>{matches ? "Passwords match." : "Not the same yet."}</p>
        ) : null}
      </div>

      <div id={`${uid}-status`} role="status" aria-live="polite" className="empty:hidden">
        {status.kind === "failed" ? (
          <p className="rounded-xl border border-alert/25 bg-alert/[0.06] px-4 py-3 text-[0.92rem] text-alert">{status.message}</p>
        ) : status.kind === "done" ? (
          <p className="flex items-center gap-2 rounded-xl border border-mandarin/30 bg-mandarin/10 px-4 py-3 text-[0.92rem] text-river">
            <CheckIcon className="shrink-0" />
            {status.message}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <button
          type="submit"
          disabled={busy}
          className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-mandarin px-6 font-display font-semibold text-ink transition-[transform,opacity] hover:-translate-y-0.5 disabled:translate-y-0 disabled:cursor-progress disabled:opacity-70"
        >
          {busy ? <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-ink/25 border-t-ink" /> : null}
          {status.kind === "submitting" ? "Saving…" : status.kind === "leaving" ? "Opening the admin…" : required ? "Set my password" : "Change password"}
        </button>
        {!required ? <p className="text-[0.85rem] text-moss">Your other devices will be logged out.</p> : null}
      </div>
    </form>
  );
}

function PasswordField({
  id,
  name,
  label,
  autoComplete,
  value,
  onChange,
  error,
  disabled,
  describedBy,
}: {
  id: string;
  name: ChangePasswordField;
  label: string;
  autoComplete: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  error?: string;
  disabled: boolean;
  describedBy?: string;
}) {
  const [shown, setShown] = useState(false);
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[0.9rem] font-medium">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={name}
          type={shown ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          onChange={onChange}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={[error ? errorId : null, describedBy].filter(Boolean).join(" ") || undefined}
          className={`h-12 w-full rounded-xl border bg-white px-4 pr-12 text-[1rem] text-ink outline-none transition-[border-color,box-shadow] focus:border-river focus:shadow-[0_0_0_3px_rgb(11_160_85/0.18)] disabled:opacity-60 ${
            error ? "border-alert/60" : "border-ink/15 hover:border-ink/30"
          }`}
        />
        <button
          type="button"
          onClick={() => setShown((v) => !v)}
          aria-label={shown ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={shown}
          className="absolute inset-y-0 right-0 grid w-12 place-items-center text-[1.15rem] text-moss transition-colors hover:text-ink"
        >
          {shown ? <EyeOffIcon /> : <EyeIcon />}
        </button>
      </div>
      {error ? (
        <p id={errorId} className="text-[0.85rem] text-alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function focusFirst(form: HTMLFormElement, errors: Errors) {
  const first = FIELDS.find((f) => errors[f]);
  if (first) (form.elements.namedItem(first) as HTMLInputElement | null)?.focus();
}
