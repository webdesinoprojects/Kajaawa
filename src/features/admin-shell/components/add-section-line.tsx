"use client";

import { PlusIcon } from "@/ui/icons";

/**
 * "+ Add section here", the line between two sections of a form (client request, 30 Dec 2026).
 * `quiet`: inside an article's list of headings, only a small plus until it is pointed at.
 */
export function AddSectionLine({ onAdd, full, note, quiet = false }: { onAdd: () => void; /** Why no more can be added, or undefined. */ full?: string; note?: string; quiet?: boolean }) {
  const label = `Add section here${note ? ` (${note})` : ""}`;
  return (
    <div className={`group/add relative flex items-center justify-center ${quiet ? "py-0.5" : "-my-2 py-1"}`}>
      <span aria-hidden="true" className="absolute inset-x-0 top-1/2 border-t border-dashed border-ink/15 transition-colors group-focus-within/add:border-river group-hover/add:border-river" />
      <button
        type="button"
        onClick={onAdd}
        disabled={Boolean(full)}
        aria-label={quiet ? label : undefined}
        title={full}
        className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-ink/15 bg-fog text-[0.82rem] font-medium text-moss transition-colors group-hover/add:border-river group-hover/add:bg-river group-hover/add:text-fog focus-visible:border-river focus-visible:bg-river focus-visible:text-fog disabled:cursor-not-allowed disabled:opacity-50 ${quiet ? "px-1.5 py-1" : "px-3.5 py-1.5"}`}
      >
        <PlusIcon />
        <span className={quiet ? "hidden pr-1.5 group-focus-within/add:inline group-hover/add:inline" : ""}>{label}</span>
      </button>
    </div>
  );
}
