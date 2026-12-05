"use client";

/**
 * Site search: a magnifier in the header opens a drawer from the top. The list
 * of pages loads on first open (`/api/search-index/`) and matching runs in the
 * browser. Enter opens the top result, so typing a destination ("Meghalaya",
 * "Shillong") and pressing Enter lands on its destination page.
 * Later this can call a search server instead; the drawer stays the same.
 */
import * as Dialog from "@radix-ui/react-dialog";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { CrossIcon, SearchIcon } from "@/ui/icons";
import { useBackToClose } from "@/ui/use-back-to-close";
import type { SearchEntry, SearchKind } from "../server/search-index";

const MAX_RESULTS = 30;

/** How strongly each kind is preferred when titles match equally well. */
const KIND_WEIGHT: Record<SearchKind, number> = {
  Destination: 6,
  Tour: 4,
  Cab: 4,
  Attraction: 3,
  Experience: 3,
  "Taxi package": 3,
  Place: 2,
  Guide: 1,
  Blog: 0,
};

/** Spellings people use for the same place. */
const ALIASES: [RegExp, string][] = [
  [/\bcherrapunj(i|ee)\b/g, "cherrapunji cherrapunjee sohra"],
  [/\bsohra\b/g, "sohra cherrapunji"],
  [/\bguwahati\b/g, "guwahati gauhati"],
  [/\bcab(s)?\b/g, "cab cabs taxi"],
  [/\btaxi(s)?\b/g, "taxi cab cabs"],
];

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();
const withAliases = (s: string) => ALIASES.reduce((acc, [re, add]) => (re.test(acc) ? `${acc} ${add}` : acc), s);

type Prepared = SearchEntry & { title: string; hay: string };

function rank(items: Prepared[], query: string): Prepared[] {
  const q = norm(query);
  if (!q) return [];
  const words = q.split(" ");
  const scored: { item: Prepared; score: number }[] = [];
  for (const item of items) {
    // Every typed word must appear (as the start of a word) in the title or extra words.
    if (!words.every((w) => item.hay.includes(` ${w}`))) continue;
    let score = KIND_WEIGHT[item.k];
    if (item.title === q) score += 40;
    else if (item.title.startsWith(q)) score += 20;
    else if (` ${item.title}`.includes(` ${q}`)) score += 10;
    if (words.every((w) => ` ${item.title}`.includes(` ${w}`))) score += 5;
    // A destination, or a place inside it ("Shillong" → Meghalaya), goes to the top.
    if (item.k === "Destination" && `${item.hay} `.includes(` ${q} `)) score += 50;
    scored.push({ item, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.item.t.length - b.item.t.length)
    .slice(0, MAX_RESULTS)
    .map((s) => s.item);
}

let cache: Promise<Prepared[]> | null = null;
function loadIndex(): Promise<Prepared[]> {
  cache ??= fetch("/api/search-index/")
    .then((r) => (r.ok ? (r.json() as Promise<SearchEntry[]>) : Promise.reject(new Error(String(r.status)))))
    .then((list) => list.map((e) => ({ ...e, title: norm(e.t), hay: ` ${withAliases(norm(`${e.t} ${e.x ?? ""}`))}` })))
    .catch((err) => {
      cache = null; // try again next time
      throw err;
    });
  return cache;
}

export function SiteSearch() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  // Phone Back closes the drawer instead of leaving the page.
  useBackToClose(open, () => setOpen(false));
  // A result was opened: close once the new page is showing.
  const [shownOn, setShownOn] = useState(pathname);
  if (pathname !== shownOn) {
    setShownOn(pathname);
    setOpen(false);
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        aria-label="Search the site"
        className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-xl transition-colors hover:bg-ink/8 max-[359px]:size-8 max-[359px]:text-lg"
      >
        <SearchIcon />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-river-deep/55 backdrop-blur-[2px] motion-safe:animate-[fade-in_0.3s_var(--ease-out-expo)]" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-x-0 top-0 z-[61] flex max-h-[85dvh] flex-col rounded-b-[1.75rem] bg-fog text-ink shadow-[0_20px_60px_-20px_rgb(8_44_41/0.5)] focus:outline-none motion-safe:animate-[sheet-down_0.45s_var(--ease-out-expo)]"
          style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
        >
          <Panel current={pathname} onClose={() => setOpen(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Panel({ current, onClose }: { current: string; onClose: () => void }) {
  const router = useRouter();
  const [items, setItems] = useState<Prepared[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    let alive = true;
    loadIndex().then(
      (list) => alive && setItems(list),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, []);

  const results = useMemo(() => (items ? rank(items, query) : []), [items, query]);
  const suggestions = useMemo(() => (items ? items.filter((i) => i.k === "Destination") : []), [items]);
  const shown = query.trim() ? results : suggestions;

  const go = (url: string) => {
    if (url === current) return onClose();
    // Replace the drawer's history entry, so Back from the result returns to this page.
    router.replace(url);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = Math.max(0, Math.min(shown.length - 1, active + (e.key === "ArrowDown" ? 1 : -1)));
      setActive(next);
      listRef.current?.children[next]?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && shown[active]) {
      e.preventDefault();
      go(shown[active].u);
    }
  };

  return (
    <div className="wrap flex min-h-0 flex-col py-4 md:py-6">
      <div className="flex items-center gap-3">
        <Dialog.Title className="sr-only">Search</Dialog.Title>
        <label className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-ink/15 bg-white/70 px-4 focus-within:border-river">
          <SearchIcon className="shrink-0 text-xl text-moss" />
          <input
            autoFocus
            type="search"
            enterKeyHint="go"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Search destinations, tours, cabs…"
            aria-label="Search the site"
            aria-controls="site-search-results"
            aria-activedescendant={shown[active] ? `site-search-${active}` : undefined}
            className="h-13 min-w-0 flex-1 bg-transparent text-[1.05rem] outline-none placeholder:text-moss/70 [&::-webkit-search-cancel-button]:hidden"
          />
        </label>
        <Dialog.Close aria-label="Close search" className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-ink/8 text-lg transition-colors hover:bg-ink hover:text-fog">
          <CrossIcon />
        </Dialog.Close>
      </div>

      <div className="mt-4 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
        {failed ? (
          <p className="py-6 text-moss">Search isn&apos;t available right now. Please try again.</p>
        ) : !items ? (
          <p className="py-6 text-moss">Loading…</p>
        ) : query.trim() && !results.length ? (
          <p className="py-6 text-moss">Nothing found for &ldquo;{query.trim()}&rdquo;.</p>
        ) : (
          <ul ref={listRef} id="site-search-results" role="listbox" aria-label="Results" className="flex flex-col">
            {shown.map((r, i) => (
              <li key={r.u} id={`site-search-${i}`} role="option" aria-selected={i === active}>
                <a
                  href={r.u}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                    e.preventDefault();
                    go(r.u);
                  }}
                  onMouseEnter={() => setActive(i)}
                  className={`flex items-center justify-between gap-4 rounded-xl px-4 py-3 transition-colors ${i === active ? "bg-river/10" : ""}`}
                >
                  <span className="min-w-0 font-display text-[1rem] leading-snug font-semibold">{r.t}</span>
                  <span className="shrink-0 text-[0.8rem] text-moss">{r.k}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
