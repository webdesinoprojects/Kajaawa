"use client";

/** "Remove" under an edit form: asks first, sends DELETE, and shows why when it's refused. */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { ConfirmProvider, useConfirm } from "@/features/admin-shell/components/confirm-dialog";
import { dangerButton, errorBox, spinner } from "@/features/admin-shell/components/ui";
import type { ApiBody } from "@/server/utils/api-response";

type Props = { url: string; label: string; title: string; text: string; backTo: string };

export function RemoveButton(props: Props) {
  return (
    <ConfirmProvider>
      <Button {...props} />
    </ConfirmProvider>
  );
}

function Button({ url, label, title, text, backTo }: Props) {
  const router = useRouter();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    if (!(await confirm({ title, text, confirmLabel: "Remove", danger: true }))) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(url, { method: "DELETE", signal: AbortSignal.timeout(30_000) });
      const reply = (await res.json()) as ApiBody;
      if (!reply.ok) {
        if (reply.error.code === "UNAUTHORIZED") window.location.assign(ADMIN_PATHS.login);
        // A refused removal explains itself in the field messages or the message.
        setError([reply.error.message, ...Object.values(reply.error.fields ?? {})].join(" "));
        setBusy(false);
        return;
      }
      router.replace(backTo);
      router.refresh();
    } catch {
      setError("Couldn't reach the server. Nothing was removed. Try again.");
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-3">
      <div role="status" aria-live="polite" className="empty:hidden">
        {error ? <p className={errorBox}>{error}</p> : null}
      </div>
      <button type="button" onClick={() => void remove()} disabled={busy} className={dangerButton}>
        {busy ? <span aria-hidden="true" className={spinner} /> : null}
        {label}
      </button>
    </div>
  );
}
