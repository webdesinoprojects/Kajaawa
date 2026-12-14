"use client";

/**
 * The themes a tour or experience ticks (Admin → Themes), with a box to add a new theme
 * right here: it is saved to the shared list at once and ticked on this item. The item
 * itself is saved with the editor's Save, as usual.
 */
import { useState } from "react";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import type { Theme } from "@/content/themes/schema";
import { Choices, getAt, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { inputClass, secondaryButton } from "@/features/admin-shell/components/ui";
import type { ApiBody } from "@/server/utils/api-response";

export function ThemePicker({ path, themes: initial, hint }: { path: Path; themes: Theme[]; hint?: string }) {
  const { data, set, disabled } = useEditor();
  const [themes, setThemes] = useState(initial);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function add() {
    const typed = name.trim();
    if (!typed || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`${ADMIN_API}/settings/themes/add/`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: typed }),
        signal: AbortSignal.timeout(30_000),
      });
      const reply = (await res.json()) as ApiBody<{ theme: Theme; themes: Theme[] }>;
      if (reply.ok) {
        const { theme, themes: list } = reply.data!;
        setThemes(list);
        // Tick it (an existing theme with that name is ticked instead of added twice).
        const ticked = (getAt(data, path) as string[] | undefined) ?? [];
        if (!ticked.includes(theme.id)) set(path, (current: unknown) => [...((current as string[] | undefined) ?? []), theme.id]);
        setName("");
      } else {
        if (reply.error.code === "UNAUTHORIZED") window.location.assign(ADMIN_PATHS.login);
        setError(reply.error.message);
      }
    } catch {
      setError("Couldn't reach the server. Try again.");
    }
    setBusy(false);
  }

  return (
    <div className="flex min-w-0 flex-col gap-3 sm:col-span-2">
      <Choices path={path} label="Themes" options={themes.map((t) => ({ value: t.id, label: t.name }))} hint={hint} />
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="new-theme" className="sr-only">
          New theme
        </label>
        <input
          id="new-theme"
          value={name}
          disabled={disabled || busy}
          maxLength={40}
          placeholder="New theme, e.g. “Wildlife”"
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void add();
            }
          }}
          className={`${inputClass(Boolean(error))} h-10 max-w-xs px-3`}
        />
        <button type="button" onClick={() => void add()} disabled={disabled || busy || !name.trim()} className={secondaryButton}>
          {busy ? "Adding…" : "Add theme"}
        </button>
      </div>
      {error ? <p className="text-[0.85rem] text-alert">{error}</p> : <p className="text-[0.82rem] text-moss">A new theme is added to Admin → Themes at once and ticked here.</p>}
    </div>
  );
}
