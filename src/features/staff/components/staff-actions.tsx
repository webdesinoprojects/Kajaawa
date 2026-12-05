"use client";

/**
 * Account actions on a staff member's page: reset password, deactivate,
 * reactivate. Deactivate and reset ask first (both log the person out).
 * The new temporary password is shown once. Not available on your own page.
 */
import * as Dialog from "@radix-ui/react-dialog";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { card, dangerButton, errorBox, primaryButton, secondaryButton, spinner } from "@/features/admin-shell/components/ui";
import type { ApiBody } from "@/server/utils/api-response";
import type { StaffMember, TemporaryPasswordReply } from "../staff.types";
import { TemporaryPassword } from "./temporary-password";
import { ADMIN_API } from "@/config/admin";

type Pending = "reset" | "deactivate" | "reactivate" | null;

export function StaffActions({ member }: { member: StaffMember }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState<"reset" | "deactivate" | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [error, setError] = useState<string | null>(null);
  const [reset, setReset] = useState<TemporaryPasswordReply | null>(null);
  const firstName = member.name.split(/\s+/)[0] || member.name;

  async function call<T>(action: Exclude<Pending, null>, url: string, init: RequestInit): Promise<T | null> {
    setPending(action);
    setError(null);
    try {
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) });
      const body = (await res.json()) as ApiBody<T>;
      if (!body.ok) {
        if (body.error.code === "UNAUTHORIZED") window.location.assign(ADMIN_PATHS.login);
        setError(body.error.message);
        return null;
      }
      return body.data ?? null;
    } catch {
      setError("Couldn't reach the server. Nothing changed. Try again.");
      return null;
    } finally {
      setPending(null);
    }
  }

  const setActive = async (active: boolean) => {
    const done = await call<StaffMember>(active ? "reactivate" : "deactivate", `${ADMIN_API}/staff/${member.id}/`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ active }),
    });
    if (done) {
      setConfirm(null);
      router.refresh();
    }
  };

  const resetPassword = async () => {
    const done = await call<TemporaryPasswordReply>("reset", `${ADMIN_API}/staff/${member.id}/password/`, { method: "POST" });
    if (done) {
      setConfirm(null);
      setReset(done);
      router.refresh();
    }
  };

  if (member.isYou) {
    return (
      <section aria-labelledby="actions-heading" className={`${card} p-6`}>
        <h2 id="actions-heading" className="font-display text-[1.15rem] font-semibold">
          Account actions
        </h2>
        <p className="mt-2 text-[0.92rem] text-moss">
          This is you. Change your password on your{" "}
          <Link href={ADMIN_PATHS.account} className="text-river underline underline-offset-2">
            account page
          </Link>
          . Another admin can deactivate you or reset your password.
        </p>
      </section>
    );
  }

  return (
    <section aria-labelledby="actions-heading" className="flex flex-col gap-4">
      {reset ? <TemporaryPassword name={reset.staff.name} email={reset.staff.email} password={reset.temporaryPassword} title={`New temporary password for ${firstName}`} /> : null}

      <div className={`${card} divide-y divide-ink/10`}>
        <h2 id="actions-heading" className="px-6 pt-6 pb-4 font-display text-[1.15rem] font-semibold">
          Account actions
        </h2>

        <Action
          title="Reset password"
          text={`Makes a new temporary password and logs ${firstName} out everywhere. They choose their own at next login.`}
        >
          <button type="button" className={secondaryButton} disabled={pending !== null || !member.active} onClick={() => setConfirm("reset")}>
            Reset password
          </button>
        </Action>

        {member.active ? (
          <Action title="Deactivate" text={`${firstName} is logged out at once and can't log in until reactivated. Nothing is deleted.`}>
            <button type="button" className={dangerButton} disabled={pending !== null} onClick={() => setConfirm("deactivate")}>
              Deactivate
            </button>
          </Action>
        ) : (
          <Action title="Reactivate" text={`Lets ${firstName} log in again with their current password and access.`}>
            <button type="button" className={primaryButton} disabled={pending !== null} onClick={() => setActive(true)}>
              {pending === "reactivate" ? <span aria-hidden="true" className={spinner} /> : null}
              {pending === "reactivate" ? "Reactivating…" : "Reactivate"}
            </button>
          </Action>
        )}
        {!member.active ? <p className="px-6 py-3 text-[0.85rem] text-moss">Reactivate {firstName} before resetting their password.</p> : null}
      </div>

      {error && confirm === null ? (
        <p role="alert" className={errorBox}>
          {error}
        </p>
      ) : null}

      <Dialog.Root
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open && pending === null) {
            setConfirm(null);
            setError(null);
          }
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-river-deep/50 backdrop-blur-[2px]" />
          <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white p-6 shadow-[0_30px_80px_-30px_rgb(8_44_41/0.6)] outline-none">
            <Dialog.Title className="font-display text-[1.25rem] font-semibold">
              {confirm === "deactivate" ? `Deactivate ${firstName}?` : `Reset ${firstName}'s password?`}
            </Dialog.Title>
            <Dialog.Description className="mt-2 leading-relaxed text-moss">
              {confirm === "deactivate"
                ? `${member.name} will be logged out now and won't be able to log in. You can reactivate them later; nothing is deleted.`
                : `${member.name} will be logged out now. You'll get a new temporary password to send them; their current password stops working.`}
            </Dialog.Description>
            {error ? (
              <p role="alert" className={`${errorBox} mt-4`}>
                {error}
              </p>
            ) : null}
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <Dialog.Close asChild>
                <button type="button" className={secondaryButton} disabled={pending !== null}>
                  Cancel
                </button>
              </Dialog.Close>
              {confirm === "deactivate" ? (
                <button type="button" className={dangerButton} disabled={pending !== null} onClick={() => setActive(false)}>
                  {pending === "deactivate" ? <span aria-hidden="true" className={spinner} /> : null}
                  {pending === "deactivate" ? "Deactivating…" : "Deactivate"}
                </button>
              ) : (
                <button type="button" className={primaryButton} disabled={pending !== null} onClick={resetPassword}>
                  {pending === "reset" ? <span aria-hidden="true" className={spinner} /> : null}
                  {pending === "reset" ? "Resetting…" : "Reset password"}
                </button>
              )}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </section>
  );
}

function Action({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 px-6 py-5 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div>
        <p className="font-medium">{title}</p>
        <p className="text-[0.88rem] text-moss">{text}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}
