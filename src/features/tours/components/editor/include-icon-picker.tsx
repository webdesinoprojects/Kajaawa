"use client";

import { fieldId, getAt, pathKey, useEditor } from "@/features/admin-shell/components/form-kit";
import { labelClass } from "@/features/admin-shell/components/ui";
import { CheckIcon } from "@/ui/icons";
import { INCLUDE_ICONS } from "../include-icons";

/**
 * "Icons on the card": every icon a tour card can show, as buttons with the icon and its
 * name. Click one to select it (it turns green), click again to remove it. Saves the
 * chosen names in the order of the grid. A name saved earlier that has no icon of its own
 * (it would show a plain tick) stays visible, marked, so it can be removed.
 */
export function IncludeIconPicker({ path, label, hint }: { path: (string | number)[]; label: string; hint?: string }) {
  const { data, set, errors, disabled } = useEditor();
  const chosen = (getAt(data, path) as string[] | undefined) ?? [];
  const names = Object.keys(INCLUDE_ICONS);
  const others = chosen.filter((n) => !names.includes(n));
  const error = errors[pathKey(path)] ?? Object.entries(errors).find(([k]) => k.startsWith(`${pathKey(path)}.`))?.[1];

  const toggle = (name: string) => {
    const next = new Set(chosen);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    set(path, [...names.filter((n) => next.has(n)), ...others.filter((n) => next.has(n))]);
  };

  const tile = (name: string, Icon: typeof CheckIcon, on: boolean, odd = false) => (
    <li key={name}>
      <button
        type="button"
        role="checkbox"
        aria-checked={on}
        disabled={disabled}
        onClick={() => toggle(name)}
        className={`flex w-full cursor-pointer flex-col items-center gap-2 rounded-xl border-2 px-3 py-4 text-[0.88rem] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
          on ? "border-mandarin bg-mandarin/10 text-ink" : "border-ink/12 bg-white/60 text-moss hover:border-ink/30 hover:text-ink"
        }`}
      >
        <span className={`grid size-12 place-items-center rounded-full text-[1.5rem] transition-colors ${on ? "bg-mandarin text-white" : "bg-cloud text-river"}`}>
          <Icon />
        </span>
        {name}
        {odd ? <span className="text-[0.75rem] text-alert">no icon of its own</span> : null}
      </button>
    </li>
  );

  return (
    <fieldset id={fieldId(path)} tabIndex={-1} className="flex min-w-0 flex-col gap-2 sm:col-span-2">
      <legend className={`${labelClass} mb-1`}>{label}</legend>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {names.map((name) => tile(name, INCLUDE_ICONS[name]!, chosen.includes(name)))}
        {others.map((name) => tile(name, CheckIcon, true, true))}
      </ul>
      <p className="text-[0.82rem] text-moss">
        {chosen.length ? `${chosen.length} selected. ` : "None selected. "}
        {hint}
      </p>
      {error ? <p className="text-[0.85rem] text-alert">{error}</p> : null}
    </fieldset>
  );
}
