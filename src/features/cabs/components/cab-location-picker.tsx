"use client";

/**
 * The tiles and cards of /cars/'s cab locations (19 Dec 2026). With no location chosen: one
 * tile per location (photo, name, how many cabs, lowest price). A tile opens that location's
 * cab cards with its Trip type chips; "All locations" and the other locations' chips sit
 * above them. The cards are drawn on the server and only shown here.
 */
import { useRef, useState } from "react";
import { BlurImage as Image } from "@/ui/blur-image";
import { ThemedList, type ThemedItem } from "@/features/destinations/components/themed-list";
import { formatInr } from "@/features/experiences/format";
import { ArrowUpRightIcon } from "@/ui/icons";

export type LocationGroup = {
  id: string;
  name: string;
  image: string;
  /** The lowest card price; 0 = none known. */
  from: number;
  themes: { id: string; label: string }[];
  items: ThemedItem[];
};

export function CabLocationPicker({ groups }: { groups: LocationGroup[] }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const current = groups.find((g) => g.id === chosen);
  const choose = (id: string | null) => {
    setChosen(id);
    // Back to the top of the section, so the new cards start in view.
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };

  return (
    <div ref={top} className="flex scroll-mt-28 flex-col gap-6">
      {current ? (
        <>
          <div role="group" aria-label="Locations" className="wrap flex flex-wrap gap-2">
            <Chip pressed={false} onClick={() => choose(null)}>
              ← All locations
            </Chip>
            {groups.map((g) => (
              <Chip key={g.id} pressed={g.id === current.id} onClick={() => choose(g.id)}>
                {g.name} <span className="opacity-60 tabular-nums">{g.items.length}</span>
              </Chip>
            ))}
          </div>
          <h3 className="wrap font-display text-[1.4rem] font-bold tracking-[-0.02em]">{current.name} cabs</h3>
          <ThemedList
            key={current.id}
            label={`${current.name} cabs`}
            themes={current.themes}
            pageSize={10}
            outerClassName="wrap flex flex-col gap-8"
            listClassName="grid gap-x-5 gap-y-8 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5"
            items={current.items}
          />
        </>
      ) : (
        <ul className="wrap grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
          {groups.map((g) => (
            <li key={g.id}>
              <button
                type="button"
                onClick={() => choose(g.id)}
                className="group relative block aspect-square w-full overflow-clip rounded-xl bg-river text-left"
              >
                <Image
                  src={g.image}
                  alt=""
                  fill
                  sizes="(min-width: 1024px) 22vw, (min-width: 768px) 30vw, 46vw"
                  className="object-cover transition-transform duration-[1.2s] ease-out-expo group-hover:scale-[1.05]"
                />
                <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-river-deep/90 via-river-deep/25 to-transparent" />
                <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3.5 text-fog sm:p-4">
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="font-display text-[1.15rem] leading-tight font-bold tracking-[-0.02em] sm:text-[1.3rem]">{g.name}</span>
                    <span className="text-[0.82rem] text-fog/85 sm:text-[0.88rem]">
                      {g.items.length} cab{g.items.length === 1 ? "" : "s"}
                      {g.from > 0 ? <span className="max-sm:hidden"> · from {formatInr(g.from)}</span> : null}
                    </span>
                  </span>
                  <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-mandarin text-ink transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                    <ArrowUpRightIcon />
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Chip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-[0.9rem] font-medium transition-colors ${
        pressed ? "border-ink bg-ink text-fog" : "border-ink/15 text-ink hover:border-ink/40"
      }`}
    >
      {children}
    </button>
  );
}
