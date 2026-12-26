"use client";

import { useState } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import type { ApiBody } from "@/server/utils/api-response";

/** Sends one change at a time from the Cab inventory cards, and keeps the reason when it is refused. */
export function useSend() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  /** The reply's data, or null after setting why not. */
  async function send<T>(url: string, method: "POST" | "PATCH" | "DELETE", body?: unknown): Promise<{ data?: T } | null> {
    if (busy) return null;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(url, { method, ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30_000) });
      const reply = (await res.json()) as ApiBody<T>;
      if (reply.ok) return { data: reply.data };
      if (reply.error.code === "UNAUTHORIZED") window.location.assign(ADMIN_PATHS.login);
      setError(Object.values(reply.error.fields ?? {})[0] ?? reply.error.message);
      return null;
    } catch {
      setError("Couldn't reach the server. Nothing was changed. Try again.");
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { send, busy, error, setError };
}
