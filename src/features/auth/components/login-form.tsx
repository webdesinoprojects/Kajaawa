"use client";

/**
 * Admin login form. Checks the fields in the browser with the same zod rules as
 * the server, then posts to <ADMIN_API>/auth/login/. On success it loads the page
 * the server names (dashboard, or the account page if the password must change).
 */
import { useId, useRef, useState } from "react";
import type { ApiBody } from "@/server/utils/api-response";
import { EyeIcon, EyeOffIcon } from "@/ui/icons";
import { authFieldErrors, loginSchema, type LoginField } from "../auth.schema";
import { ADMIN_API } from "@/config/admin";

type Errors = Partial<Record<LoginField, string>>;
type Status = { kind: "idle" } | { kind: "submitting" } | { kind: "failed"; message: string } | { kind: "success" };

const TIMEOUT_MS = 20_000;

export function LoginForm() {
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [showPassword, setShowPassword] = useState(false);

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (status.kind === "submitting" || status.kind === "success") return;
    const form = e.currentTarget;
    const data = new FormData(form);
    const input = { email: String(data.get("email") ?? ""), password: String(data.get("password") ?? "") };

    const local = loginSchema.safeParse(input);
    if (!local.success) {
      const found = authFieldErrors<LoginField>(local.error);
      setErrors(found);
      setStatus({ kind: "idle" });
      focusFirst(form, found);
      return;
    }

    setErrors({});
    setStatus({ kind: "submitting" });
    let body: ApiBody<{ redirectTo: string }>;
    try {
      const res = await fetch(`${ADMIN_API}/auth/login/`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      body = (await res.json()) as ApiBody<{ redirectTo: string }>;
    } catch {
      setStatus({ kind: "failed", message: "Couldn't reach the server. Check your connection and try again." });
      return;
    }

    if (body.ok && body.data) {
      setStatus({ kind: "success" });
      // A full load, so every server component reads the new session cookie.
      window.location.assign(body.data.redirectTo);
      return;
    }
    if (!body.ok) {
      const found = (body.error.fields ?? {}) as Errors;
      setErrors(found);
      setStatus({ kind: "failed", message: body.error.message });
      if (body.error.code === "UNAUTHORIZED") {
        const password = form.elements.namedItem("password") as HTMLInputElement | null;
        if (password) {
          password.value = "";
          password.focus();
        }
      } else focusFirst(form, found);
    }
  };

  const busy = status.kind === "submitting" || status.kind === "success";
  const fieldId = (f: LoginField) => `${uid}-${f}`;
  const errorId = (f: LoginField) => `${uid}-${f}-error`;

  return (
    // method="post": submitted before the page's script is ready, the browser would
    // otherwise send the form as a GET and put the password in the address bar.
    <form ref={formRef} method="post" noValidate onSubmit={onSubmit} aria-describedby={`${uid}-status`} className="flex flex-col gap-5">
      <Field label="Email" htmlFor={fieldId("email")} error={errors.email} errorId={errorId("email")}>
        <input
          id={fieldId("email")}
          name="email"
          type="email"
          autoComplete="username"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          disabled={busy}
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? errorId("email") : undefined}
          className={inputClass(Boolean(errors.email))}
        />
      </Field>

      <Field label="Password" htmlFor={fieldId("password")} error={errors.password} errorId={errorId("password")}>
        <div className="relative">
          <input
            id={fieldId("password")}
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            disabled={busy}
            aria-invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? errorId("password") : undefined}
            className={`${inputClass(Boolean(errors.password))} pr-12`}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            className="absolute inset-y-0 right-0 grid w-12 place-items-center text-[1.15rem] text-moss transition-colors hover:text-ink"
          >
            {showPassword ? <EyeOffIcon /> : <EyeIcon />}
          </button>
        </div>
      </Field>

      <div id={`${uid}-status`} role="status" aria-live="polite" className="min-h-0 empty:hidden">
        {status.kind === "failed" ? (
          <p className="rounded-xl border border-alert/25 bg-alert/[0.06] px-4 py-3 text-[0.92rem] text-alert">{status.message}</p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={busy}
        className="mt-1 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-mandarin px-5 font-display font-semibold text-ink transition-[transform,opacity] hover:-translate-y-0.5 disabled:translate-y-0 disabled:cursor-progress disabled:opacity-70"
      >
        {status.kind === "submitting" ? <Spinner /> : null}
        {status.kind === "submitting" ? "Checking…" : status.kind === "success" ? "Opening the admin…" : "Log in"}
      </button>
    </form>
  );
}

function Field({ label, htmlFor, error, errorId, children }: { label: string; htmlFor: string; error?: string; errorId: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-[0.9rem] font-medium">
        {label}
      </label>
      {children}
      {error ? (
        <p id={errorId} className="text-[0.85rem] text-alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const inputClass = (invalid: boolean) =>
  `h-12 w-full rounded-xl border bg-white px-4 text-[1rem] text-ink outline-none transition-[border-color,box-shadow] placeholder:text-moss/60 focus:border-river focus:shadow-[0_0_0_3px_rgb(11_160_85/0.18)] disabled:opacity-60 ${
    invalid ? "border-alert/60" : "border-ink/15 hover:border-ink/30"
  }`;

function Spinner() {
  return <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-ink/25 border-t-ink" />;
}

function focusFirst(form: HTMLFormElement, errors: Errors) {
  const first = (["email", "password"] as const).find((f) => errors[f]);
  if (first) (form.elements.namedItem(first) as HTMLInputElement | null)?.focus();
}
