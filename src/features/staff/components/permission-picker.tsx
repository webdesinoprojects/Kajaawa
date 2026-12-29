"use client";

/**
 * Pick what a staff member can open: one row per admin section, each with
 * No access / View / Edit own / Edit. Each one includes those before it; Edit own (add, and
 * change only what they added) is offered where staff add items of their own. The section list comes from the
 * server (src/server/auth/permissions.ts) as plain data.
 *
 * `value` is the permission list, e.g. ["enquiries:view", "enquiries:edit"].
 */

export type PickerSection = { id: string; label: string; hint?: string; /** Offers "Edit own". */ own: boolean };
type Level = "none" | "view" | "edit_own" | "edit";

const LEVELS: { id: Level; label: string }[] = [
  { id: "none", label: "No access" },
  { id: "view", label: "View" },
  { id: "edit_own", label: "Edit own" },
  { id: "edit", label: "Edit" },
];

export function PermissionPicker({
  sections,
  value,
  onChange,
  disabled,
  name = "permissions",
}: {
  sections: PickerSection[];
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  name?: string;
}) {
  const levelOf = (section: string): Level =>
    value.includes(`${section}:edit`) ? "edit" : value.includes(`${section}:edit_own`) ? "edit_own" : value.includes(`${section}:view`) ? "view" : "none";

  const setLevel = (section: string, level: Level) => {
    const others = value.filter((p) => !p.startsWith(`${section}:`));
    const added = level === "none" ? [] : level === "view" ? [`${section}:view`] : [`${section}:view`, `${section}:${level}`];
    onChange([...others, ...added]);
  };

  return (
    <fieldset disabled={disabled} className="overflow-clip rounded-xl border border-ink/12 disabled:opacity-60">
      <legend className="sr-only">What they can open</legend>
      <ul className="divide-y divide-ink/10">
        {sections.map((section) => {
          const current = levelOf(section.id);
          return (
            <li key={section.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-medium">{section.label}</p>
                {section.hint ? <p className="text-[0.82rem] text-moss">{section.hint}</p> : null}
              </div>
              <div role="radiogroup" aria-label={`${section.label} access`} className="inline-flex shrink-0 self-start rounded-lg sm:self-auto bg-fog p-1">
                {LEVELS.filter((level) => level.id !== "edit_own" || section.own).map((level) => {
                  const checked = current === level.id;
                  return (
                    <label
                      key={level.id}
                      className={`relative cursor-pointer rounded-md px-2 py-1.5 text-[0.8rem] whitespace-nowrap sm:px-3 sm:text-[0.85rem] transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-mandarin ${
                        checked
                          ? level.id === "none"
                            ? "bg-white font-medium text-ink shadow-[0_1px_2px_rgb(8_44_41/0.12)]"
                            : "bg-river font-medium text-cloud"
                          : "text-moss hover:text-ink"
                      }`}
                    >
                      <input
                        type="radio"
                        className="sr-only"
                        name={`${name}-${section.id}`}
                        value={level.id}
                        checked={checked}
                        onChange={() => setLevel(section.id, level.id)}
                      />
                      {level.label}
                    </label>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
