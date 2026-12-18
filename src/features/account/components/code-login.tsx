"use client";

/**
 * Email → code → logged in. Used by the login page now and by the booking forms in
 * Phase 4 (CUSTOMER_ACCOUNTS.md). The code goes in one real input (so paste, phone
 * autofill from the email and screen readers all work), drawn as 6 boxes.
 *
 * No <form> of its own: inside a booking form a nested form isn't allowed, so Enter and
 * the buttons are handled here and never submit the form around it.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { LOGIN_CODE } from "@/config/account";
import type { CustomerView } from "../account.schema";
import { AccountRequestError, sendLoginCode, verifyLoginCode } from "../account-client";

const INPUT =
  "w-full rounded-lg border border-ink/15 bg-fog px-3.5 py-3 text-[0.98rem] placeholder:text-moss/50 focus:border-ink focus:outline-none aria-invalid:border-alert";
const BUTTON =
  "w-full cursor-pointer rounded-xl bg-mandarin px-6 py-3.5 font-display font-semibold text-ink transition-transform hover:-translate-y-px disabled:cursor-wait disabled:opacity-60 disabled:hover:translate-y-0";
const LINK = "cursor-pointer font-medium text-river underline underline-offset-4 hover:text-ink disabled:cursor-default disabled:text-moss disabled:no-underline";

type Props = {
  onDone: (customer: CustomerView) => void;
  /** Filled in when the booking form already knows the email. */
  initialEmail?: string;
  /** The main button's words on the email step. */
  sendLabel?: string;
  /** The email field's label and the line under it. */
  emailLabel?: string;
  emailHint?: string;
  /** The button's words on the code step. */
  verifyLabel?: string;
  /** A message from the form around it (e.g. "Verify your email to continue"). */
  outsideError?: string;
  /** Hide the label above the email box and show it as the placeholder instead (used inside booking forms). */
  hideEmailLabel?: boolean;
  /** Email box and button on one line, to keep a booking form short. */
  compact?: boolean;
};

/** True for Enter, which is then kept from submitting the form around it. */
const isEnter = (e: KeyboardEvent<HTMLInputElement>) => {
  if (e.key !== "Enter") return false;
  e.preventDefault();
  return true;
};

export function CodeLogin({ onDone, initialEmail = "", sendLabel = "Send code", emailLabel = "Email", emailHint, verifyLabel = "Log in", outsideError, hideEmailLabel = false, compact = false }: Props) {
  const uid = useId();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const codeRef = useRef<HTMLInputElement>(null);

  // The "Send a new code (45 s)" countdown.
  useEffect(() => {
    if (step !== "code" || resendAt <= now) return;
    const t = setTimeout(() => setNow(Date.now()), 1000);
    return () => clearTimeout(t);
  }, [step, resendAt, now]);

  useEffect(() => {
    if (step === "code") codeRef.current?.focus();
  }, [step]);

  const fail = (e: unknown, field: "email" | "code") => {
    if (e instanceof AccountRequestError) {
      const message = e.fields[field];
      // On the code step the email field isn't shown: its message goes in the box below.
      const showOnField = !!message && (field === "code" || step === "email");
      setFieldError(showOnField ? message : null);
      setError(showOnField ? null : (message ?? e.message));
    } else {
      setError("Something went wrong. Please try again.");
    }
  };

  async function send() {
    if (busy) return;
    setBusy(true);
    setError(null);
    setFieldError(null);
    setNotice(null);
    try {
      const sent = await sendLoginCode(email);
      setEmail(sent.email);
      setCode("");
      setStep("code");
      setNow(Date.now());
      setResendAt(Date.now() + sent.resendAfterSeconds * 1000);
      setNotice(step === "code" ? "A new code is on its way. Only the newest code works." : null);
    } catch (e) {
      fail(e, "email");
    } finally {
      setBusy(false);
    }
  }

  async function verify(value: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setFieldError(null);
    setNotice(null);
    try {
      onDone(await verifyLoginCode(email, value));
    } catch (e) {
      fail(e, "code");
      setCode("");
      codeRef.current?.focus();
    } finally {
      setBusy(false);
    }
  }

  const onCodeInput = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, LOGIN_CODE.length);
    setCode(digits);
    setFieldError(null);
    if (digits.length === LOGIN_CODE.length) void verify(digits);
  };

  const alert = error ? (
    <p role="alert" className="rounded-xl border border-alert/30 bg-alert/5 px-4 py-3 text-[0.9rem] leading-relaxed">
      {error}
    </p>
  ) : null;

  if (step === "email") {
    return (
      <div className={compact ? "grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-1" : "flex flex-col gap-4"}>
        <p className={compact ? "contents" : "flex flex-col gap-1.5"}>
          <label htmlFor={`${uid}-email`} className={hideEmailLabel ? "sr-only" : "text-[0.85rem] font-medium"}>
            {emailLabel}
          </label>
          <input
            id={`${uid}-email`}
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            maxLength={254}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setFieldError(null);
            }}
            onKeyDown={(e) => {
              if (isEnter(e)) void send();
            }}
            aria-invalid={!!(fieldError || outsideError) || undefined}
            aria-describedby={fieldError ? `${uid}-email-error` : `${uid}-email-hint`}
            placeholder={hideEmailLabel ? emailLabel : "you@example.com"}
            className={compact ? `${INPUT} col-start-1 row-start-1 min-w-0 py-2! text-[1rem]! md:text-[0.92rem]!` : INPUT}
          />
          {fieldError || outsideError ? (
            <span id={`${uid}-email-error`} className={`text-[0.82rem] text-alert ${compact ? "col-span-2" : ""}`}>
              {fieldError ?? outsideError}
            </span>
          ) : (
            <span id={`${uid}-email-hint`} className={`text-moss ${compact ? "col-span-2 text-[0.76rem]" : "text-[0.82rem]"}`}>
              {emailHint ?? `We’ll email you a ${LOGIN_CODE.length}-digit code. No password needed.`}
            </span>
          )}
        </p>
        {compact && alert ? <div className="col-span-2">{alert}</div> : alert}
        <button type="button" onClick={() => void send()} disabled={busy} aria-busy={busy} className={compact ? `${BUTTON} col-start-2 row-start-1 w-auto! px-4! py-2! text-[0.9rem]` : BUTTON}>
          {busy ? "Sending…" : sendLabel}
        </button>
      </div>
    );
  }

  const wait = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const submitCode = () => {
    if (code.length === LOGIN_CODE.length) void verify(code);
    else setFieldError(`Enter the ${LOGIN_CODE.length}-digit code.`);
  };
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[0.95rem] leading-relaxed text-moss">
        We sent a {LOGIN_CODE.length}-digit code to <strong className="font-semibold text-ink [overflow-wrap:anywhere]">{email}</strong>. It works for{" "}
        {LOGIN_CODE.validMinutes} minutes.{" "}
        <button
          type="button"
          className={LINK}
          onClick={() => {
            setStep("email");
            setCode("");
            setError(null);
            setFieldError(null);
            setNotice(null);
          }}
        >
          Change email
        </button>
      </p>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${uid}-code`} className="text-[0.85rem] font-medium">
          Code
        </label>
        <div className="relative">
          <div aria-hidden className="grid grid-cols-6 gap-2">
            {Array.from({ length: LOGIN_CODE.length }, (_, i) => {
              const active = !busy && i === Math.min(code.length, LOGIN_CODE.length - 1);
              return (
                <span
                  key={i}
                  data-active={active || undefined}
                  className={`grid h-14 place-items-center rounded-lg border bg-fog font-mono text-[1.5rem] font-semibold tabular-nums transition-colors ${
                    fieldError ? "border-alert" : "border-ink/15"
                  } data-active:border-ink`}
                >
                  {code[i] ?? ""}
                </span>
              );
            })}
          </div>
          <input
            ref={codeRef}
            id={`${uid}-code`}
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={LOGIN_CODE.length + 4}
            value={code}
            disabled={busy}
            onChange={(e) => onCodeInput(e.target.value)}
            onKeyDown={(e) => {
              if (isEnter(e)) submitCode();
            }}
            aria-invalid={!!fieldError || undefined}
            aria-describedby={fieldError ? `${uid}-code-error` : undefined}
            className="absolute inset-0 h-full w-full cursor-text bg-transparent text-transparent caret-transparent outline-none selection:bg-transparent"
          />
        </div>
        {fieldError ? (
          <span id={`${uid}-code-error`} role="alert" className="text-[0.82rem] text-alert">
            {fieldError}
          </span>
        ) : null}
      </div>

      {notice ? <p className="text-[0.88rem] text-moss">{notice}</p> : null}
      {alert}

      <button type="button" onClick={submitCode} disabled={busy} aria-busy={busy} className={BUTTON}>
        {busy ? "Checking…" : verifyLabel}
      </button>

      <p className="text-center text-[0.88rem] text-moss">
        Didn’t get it? Check your spam folder, or{" "}
        <button type="button" onClick={() => void send()} disabled={busy || wait > 0} className={LINK}>
          {wait > 0 ? `send a new code (${wait} s)` : "send a new code"}
        </button>
      </p>
    </div>
  );
}
