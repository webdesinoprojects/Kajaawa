/** Saving on the Cab inventory screen. Browser only. */

/** PUT a JSON body; the reply's data. Throws the server's message on failure. */
export async function put<T = unknown>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(30_000) });
  const json = (await res.json().catch(() => null)) as { ok?: boolean; data?: T; error?: { message?: string; fields?: Record<string, string> } } | null;
  if (!res.ok || !json?.ok) {
    const field = json?.error?.fields ? Object.values(json.error.fields)[0] : undefined;
    throw new Error(field ?? json?.error?.message ?? "Could not save. Please try again.");
  }
  return json.data as T;
}
export const messageOf = (e: unknown) => (e instanceof Error && e.name !== "TimeoutError" ? e.message : "Could not save. Please try again.");
