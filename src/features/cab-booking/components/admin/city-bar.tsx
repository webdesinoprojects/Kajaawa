"use client";

/**
 * The cities on Admin → Cab inventory (client request, 25 Dec 2026; they were on Cab fares →
 * Service areas): pick one, add one, rename or remove the one shown. With many cities a search
 * box narrows the list.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { ConfirmProvider, useConfirm } from "@/features/admin-shell/components/confirm-dialog";
import { card, dangerButton, errorBox, inputClass, primaryButton, secondaryButton, spinner } from "@/features/admin-shell/components/ui";
import type { ApiBody } from "@/server/utils/api-response";
import type { InventoryCity } from "../../cab-inventory.types";

/** From this many cities on, the search box shows. */
const SEARCH_FROM = 9;
const CITIES_API = `${ADMIN_API}/cab-inventory/cities/`;

type Props = { cities: InventoryCity[]; current: InventoryCity | null; canEdit: boolean; from?: string };

export function CityBar(props: Props) {
  return (
    <ConfirmProvider>
      <Bar {...props} />
    </ConfirmProvider>
  );
}

function Bar({ cities, current, canEdit, from }: Props) {
  const router = useRouter();
  const confirm = useConfirm();
  const [search, setSearch] = useState("");
  const [mode, setMode] = useState<"add" | "rename" | null>(cities.length ? null : "add");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const href = (id: string) => `${ADMIN_PATHS.cabInventory}?city=${id}${from ? `&from=${from}` : ""}`;
  const word = search.trim().toLowerCase();
  const shown = cities.filter((c) => c.name.toLowerCase().includes(word));

  const open = (next: "add" | "rename") => {
    setMode(next);
    setName(next === "rename" ? (current?.name ?? "") : "");
    setError("");
  };

  /** Sends one change; the reply's data, or null after showing why not. */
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

  async function save() {
    if (!name.trim()) return setError("Type the city's name.");
    const renaming = mode === "rename" && current;
    const done = renaming
      ? await send<{ id: string }>(`${CITIES_API}${current.id}/`, "PATCH", { name })
      : await send<{ id: string }>(CITIES_API, "POST", { name });
    if (!done) return;
    setMode(null);
    setSearch("");
    if (!renaming && done.data) router.push(href(done.data.id));
    router.refresh();
  }

  async function remove() {
    if (!current) return;
    const ok = await confirm({ title: `Remove ${current.name}?`, text: "Its cab numbers go with it, on every date. Refused while a fare or a booking still uses this city.", confirmLabel: "Remove", danger: true });
    if (!ok || !(await send(`${CITIES_API}${current.id}/`, "DELETE"))) return;
    router.replace(ADMIN_PATHS.cabInventory);
    router.refresh();
  }

  return (
    <section aria-label="Cities" className={`${card} mb-5 flex flex-col gap-4 p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-[1.2rem] font-semibold tracking-[-0.01em]">Cities</h2>
        {cities.length >= SEARCH_FROM ? (
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search cities" aria-label="Search cities" className={`${inputClass()} h-10! w-56! px-3!`} />
        ) : null}
      </div>

      {cities.length ? (
        <nav aria-label="Cities" className="flex max-h-56 flex-wrap gap-2 overflow-y-auto">
          {shown.map((c) => (
            <Link
              key={c.id}
              href={href(c.id)}
              aria-current={c.id === current?.id ? "page" : undefined}
              className={`rounded-full border px-3.5 py-1.5 text-[0.9rem] transition-colors ${c.id === current?.id ? "border-river bg-river text-cloud" : "border-ink/15 bg-white text-ink hover:border-ink/35"}`}
            >
              {c.name}
            </Link>
          ))}
          {shown.length ? null : <p className="text-[0.9rem] text-moss">No city matches “{search.trim()}”.</p>}
        </nav>
      ) : (
        <p className="text-[0.92rem] text-moss">No cities yet. Add the first one, then set how many cabs it has.</p>
      )}

      {canEdit && mode ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
          className="flex flex-col gap-2"
        >
          <label htmlFor="city-name" className="text-[0.9rem] font-medium">
            {mode === "rename" ? `New name for ${current?.name}` : "New city"}
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <input id="city-name" autoFocus={cities.length > 0} value={name} maxLength={100} disabled={busy} onChange={(e) => setName(e.target.value)} placeholder="Guwahati" aria-invalid={Boolean(error) || undefined} className={`${inputClass(Boolean(error))} h-11! w-64! px-3!`} />
            <button type="submit" disabled={busy} className={primaryButton}>
              {busy ? <span className={spinner} aria-hidden="true" /> : null}
              {mode === "rename" ? "Save name" : "Add city"}
            </button>
            {cities.length ? (
              <button type="button" disabled={busy} onClick={() => { setMode(null); setError(""); }} className={secondaryButton}>
                Cancel
              </button>
            ) : null}
          </div>
          <p className="text-[0.82rem] text-moss">Just the city&apos;s name. “Guwahati” also covers Guwahati Airport, Guwahati City and any Guwahati hotel.</p>
        </form>
      ) : canEdit ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => open("add")} className={primaryButton}>
            Add city
          </button>
          {current ? (
            <>
              <button type="button" onClick={() => open("rename")} className={secondaryButton}>
                Rename {current.name}
              </button>
              <button type="button" disabled={busy} onClick={() => void remove()} className={dangerButton}>
                Remove {current.name}
              </button>
            </>
          ) : null}
        </div>
      ) : null}
      <div role="status" aria-live="polite" className="empty:hidden">
        {error ? <p className={errorBox}>{error}</p> : null}
      </div>
    </section>
  );
}
