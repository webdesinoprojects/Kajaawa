"use client";

/**
 * Site search: the header's search (every page but home) and the home page's bar open a drawer
 * from the top. The list
 * of pages loads on first open (`/api/search-index/`) and matching runs in the
 * browser. Enter opens the top result, so typing a destination ("Meghalaya",
 * "Shillong") and pressing Enter lands on its destination page.
 * Later this can call a search server instead; the drawer stays the same.
 */
import * as Dialog from "@radix-ui/react-dialog";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRightIcon, CrossIcon, SearchIcon } from "@/ui/icons";
import { useBackToClose } from "@/ui/use-back-to-close";
import type { SearchEntry, SearchKind } from "../server/search-index";

/** The most results listed in one group. */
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
  [/\bcherrapunj(i|ee)\b/, "cherrapunji cherrapunjee sohra"],
  [/\bsohra\b/, "sohra cherrapunji"],
  [/\bguwahati\b/, "guwahati gauhati"],
  [/\bcabs?\b/, "cab cabs taxi"],
  [/\btaxis?\b/, "taxi cab cabs"],
  [/\btours?\b/, "tour tours"],
  [/\bpackages?\b/, "package packages"],
];

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();
const withAliases = (s: string) => ALIASES.reduce((acc, [re, add]) => (re.test(acc) ? `${acc} ${add}` : acc), s);

type Prepared = SearchEntry & { title: string; hay: string };
/** `whole`: every typed word is a whole word of it ("tour" in "Shillong Tour", not in "Shillong Tourism"). */
type Found = Prepared & { whole: boolean };

function rank(items: Prepared[], query: string): Found[] {
  const q = norm(query);
  if (!q) return [];
  const words = q.split(" ");
  const scored: { item: Found; score: number }[] = [];
  for (const item of items) {
    // Every typed word must appear (as the start of a word) in the title or extra words.
    if (!words.every((w) => item.hay.includes(` ${w}`))) continue;
    const whole = words.every((w) => `${item.hay} `.includes(` ${w} `));
    let score = KIND_WEIGHT[item.k] + (whole ? 8 : 0);
    if (item.title === q) score += 40;
    else if (item.title.startsWith(q)) score += 20;
    else if (` ${item.title}`.includes(` ${q}`)) score += 10;
    if (words.every((w) => ` ${item.title}`.includes(` ${w}`))) score += 5;
    // A destination, or a place inside it ("Shillong" → Meghalaya), goes to the top.
    if (item.k === "Destination" && `${item.hay} `.includes(` ${q} `)) score += 50;
    scored.push({ item: { ...item, whole }, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.item.t.length - b.item.t.length)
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

/** Start loading the list early (idle, hover, focus) so the drawer opens with results ready. */
const preload = () => void loadIndex().catch(() => {});

/**
 * The drawer shows one group at a time. The first group is the default; typing jumps to the first
 * group that has matches. A group the visitor picked stays while it has matches; with none it
 * gives way in the same way, so a search never ends in "nothing found" while another group has it
 * (client request, 29 Dec 2026). Whole words count first: "guwahati tour" opens Tours, not the
 * "Guwahati Tourism" guide under Destinations.
 */
const GROUPS: { id: string; label: string; kinds: SearchKind[] }[] = [
  // Every old guide, blog post and page about Kajaawa too: they have no group of their own (29 Dec 2026).
  { id: "destinations", label: "Destinations", kinds: ["Destination", "Place", "Guide", "Blog"] },
  { id: "tours", label: "Tours", kinds: ["Tour"] },
  { id: "cabs", label: "Cabs", kinds: ["Cab", "Taxi package"] },
  { id: "experiences", label: "Experiences", kinds: ["Experience"] },
  // Attractions have their own filter; "Guides & blog" was removed (client request, 19 Dec 2026).
  { id: "attractions", label: "Attractions", kinds: ["Attraction"] },
];
/** The tour package lists are guides by kind, but found under Tours. */
const inGroup = (g: (typeof GROUPS)[number], e: SearchEntry) => (e.l === "Tour packages" ? g.id === "tours" : g.kinds.includes(e.k));
const PREVIEW = 8; // how many to show before the visitor types
const SEARCH_HINTS = [
  "Search destinations…",
  "Search cabs…",
  "Search tours…",
  "Search experiences…",
  "Search attractions…",
] as const;

function SearchHintTicker({ hints }: { hints: readonly string[] }) {
  const rows = [...hints, hints[0]];
  const [step, setStep] = useState(0);
  const [instant, setInstant] = useState(false);

  useEffect(() => {
    // One hint: nothing to rotate.
    if (hints.length < 2) return;
    const id = window.setInterval(() => {
      setInstant(false);
      setStep((s) => (s >= hints.length ? 1 : s + 1));
    }, 2400);
    return () => window.clearInterval(id);
  }, [hints.length]);

  useEffect(() => {
    if (step !== hints.length) return;
    const t = window.setTimeout(() => {
      setInstant(true);
      setStep(0);
    }, 550);
    return () => window.clearTimeout(t);
  }, [step, hints.length]);

  return (
    <span aria-hidden="true" className="relative block h-6 min-w-0 flex-1 overflow-hidden text-[0.95rem] leading-6 text-moss/80">
      <span
        className="flex flex-col will-change-transform"
        style={{
          transform: `translate3d(0, -${step * 1.5}rem, 0)`,
          transitionProperty: "transform",
          transitionDuration: instant ? "0ms" : "500ms",
          transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
        }}
      >
        {rows.map((hint, i) => (
          <span key={i} className="block h-6 shrink-0 truncate leading-6">
            {hint}
          </span>
        ))}
      </span>
    </span>
  );
}

// The header's search: a round icon on phones and tablets, a slim bar from 1024px up, where it fits.
const HEADER_TRIGGER =
  "grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-xl transition-colors max-lg:ml-auto max-lg:hover:bg-ink/8 max-[399px]:-mx-1 max-[399px]:size-9 max-[359px]:size-8 max-[359px]:text-lg lg:flex lg:w-auto lg:min-w-0 lg:max-w-md lg:flex-1 lg:items-center lg:gap-2.5 lg:border lg:border-ink/15 lg:bg-white/80 lg:px-4 lg:text-left lg:hover:border-river lg:focus-visible:border-river";

function HeaderTriggerFace() {
  return (
    <>
      <SearchIcon className="shrink-0 lg:text-lg lg:text-moss" />
      <span className="hidden min-w-0 truncate text-[0.9rem] leading-6 text-moss lg:block">Search destinations, tours, cabs…</span>
    </>
  );
}

/** Holds the header search's place (same look and size) where the page address is not known yet. */
export function HeaderSearchFallback() {
  return (
    <span aria-hidden="true" className={HEADER_TRIGGER}>
      <HeaderTriggerFace />
    </span>
  );
}

export function SiteSearch({
  variant = "header",
  hints = SEARCH_HINTS,
  button = "Search",
}: {
  variant?: "header" | "bar";
  /** The bar's rotating hints and its button text (the home page's, from Admin → Home page). */
  hints?: readonly string[];
  button?: string;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 1500));
    idle(preload);
  }, []);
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
      {variant === "bar" ? (
        // A wide search bar for the home page: looks like a text box, opens the same drawer.
        <Dialog.Trigger
          aria-label="Search the site"
          onPointerEnter={preload}
          onFocus={preload}
          className="group flex h-12 w-full min-w-0 cursor-pointer items-center gap-3 rounded-full border border-ink/15 bg-white/80 pr-1.5 pl-4 text-left shadow-[0_8px_24px_-14px_rgb(8_44_41/0.35)] transition-colors hover:border-river focus-visible:border-river"
        >
          <SearchIcon className="shrink-0 text-xl text-moss" />
          <span className="sr-only">Search destinations, tours, cabs</span>
          <SearchHintTicker hints={hints.length ? hints : SEARCH_HINTS} />
          <span className="grid h-9 shrink-0 place-items-center rounded-full bg-ink px-4 font-display text-[0.85rem] font-semibold text-fog transition-colors group-hover:bg-river">
            {button}
          </span>
        </Dialog.Trigger>
      ) : (
        <Dialog.Trigger
          aria-label="Search the site"
          onPointerEnter={preload}
          onFocus={preload}
          className={HEADER_TRIGGER}
        >
          <HeaderTriggerFace />
        </Dialog.Trigger>
      )}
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
  const [picked, setPicked] = useState<{ id: string; query: string } | null>(null); // a group the visitor chose, and the words typed then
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

  const hasQuery = query.trim().length > 0;
  const results = useMemo(() => (items && hasQuery ? rank(items, query) : []), [items, query, hasQuery]);
  const counts = useMemo(
    () => GROUPS.map((g) => results.filter((r) => inGroup(g, r)).length),
    [results],
  );
  const whole = useMemo(() => GROUPS.map((g) => results.some((r) => r.whole && r.l !== "Page" && inGroup(g, r))), [results]);
  // The picked group while it has matches (or nothing is typed), else the first one that has:
  // whole-word matches first. A group picked for the words as they stand always stays.
  const anyWhole = whole.includes(true);
  const autoId = GROUPS[Math.max(0, anyWhole ? whole.indexOf(true) : counts.findIndex((n) => n > 0))].id;
  const pickedIndex = GROUPS.findIndex((g) => g.id === picked?.id);
  const keepPicked = pickedIndex >= 0 && (!hasQuery || (counts[pickedIndex] > 0 && (picked!.query === query || whole[pickedIndex] || !anyWhole)) || counts.every((n) => n === 0));
  const group = GROUPS.find((g) => g.id === (keepPicked ? picked!.id : hasQuery ? autoId : GROUPS[0].id)) ?? GROUPS[0];

  const shown = useMemo(() => {
    if (!items) return [];
    if (hasQuery) return results.filter((r) => inGroup(group, r)).slice(0, MAX_RESULTS);
    // Nothing typed yet: the group's own list (all destinations, the first few of the rest).
    const own = items.filter((i) => inGroup(group, i));
    return group.id === "destinations" ? own.filter((i) => i.k === "Destination") : own.slice(0, PREVIEW);
  }, [items, results, group, hasQuery]);

  const go = (url: string) => {
    if (url === current) return onClose();
    // Replace the drawer's history entry, so Back from the result returns to this page.
    router.replace(url);
  };

  const choose = (id: string) => {
    setPicked({ id, query });
    setActive(0);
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
    <div className="wrap flex min-h-0 flex-col py-4 md:py-5">
      <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-col">
        <div className="flex items-center gap-3">
          <Dialog.Title className="sr-only">Search</Dialog.Title>
          <label className="flex min-w-0 flex-1 items-center gap-3 rounded-full border border-ink/15 bg-white/70 px-4 focus-within:border-river">
            <SearchIcon className="shrink-0 text-lg text-moss" />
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
              className="h-11 min-w-0 flex-1 bg-transparent text-[1rem] outline-none placeholder:text-moss/70 [&::-webkit-search-cancel-button]:hidden"
            />
          </label>
          <Dialog.Close aria-label="Close search" className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full bg-ink/8 text-base transition-colors hover:bg-ink hover:text-fog">
            <CrossIcon />
          </Dialog.Close>
        </div>

        <div role="tablist" aria-label="What to search" className="scrollbar-none -mx-1 mt-3 flex shrink-0 gap-1.5 overflow-x-auto px-1 pb-1">
          {GROUPS.map((g, i) => (
            <button
              key={g.id}
              type="button"
              role="tab"
              aria-selected={g.id === group.id}
              // Nothing to show there for these words.
              disabled={hasQuery && counts[i] === 0 && counts.some((n) => n > 0)}
              onClick={() => choose(g.id)}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 font-display text-[0.875rem] font-medium whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-45 ${
                g.id === group.id ? "bg-ink text-fog" : "bg-ink/6 text-moss hover:bg-ink/12 hover:text-ink"
              }`}
            >
              {g.label}
              {hasQuery && items ? (
                <span className={`text-[0.75rem] tabular-nums ${g.id === group.id ? "text-fog/70" : "text-moss/70"}`}>{counts[i]}</span>
              ) : null}
            </button>
          ))}
        </div>

        <div className="mt-3 min-h-0 overflow-y-auto overscroll-contain">
          {failed ? (
            <p className="py-6 text-moss">Search isn&apos;t available right now. Please try again.</p>
          ) : !items ? (
            <ul aria-label="Loading results" className="flex flex-col gap-2 py-1">
              {[0, 1, 2, 3].map((n) => (
                <li key={n} className="h-12 animate-pulse rounded-xl bg-ink/6" />
              ))}
            </ul>
          ) : hasQuery && !shown.length ? (
            <p className="py-6 text-moss">
              Nothing found for &ldquo;{query.trim()}&rdquo;. Try another word.
            </p>
          ) : (
            <>
              {!hasQuery ? <p className="label px-1 pb-1 text-moss">{group.id === "destinations" ? "All destinations" : `Popular ${group.label.toLowerCase()}`}</p> : null}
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
                      className={`flex items-center justify-between gap-4 rounded-xl px-3 py-2.5 transition-colors ${i === active ? "bg-river/10" : ""}`}
                    >
                      <span className="min-w-0">
                        <span className="block font-display text-[0.975rem] leading-snug font-semibold">{r.t}</span>
                        {group.kinds.length > 1 || r.l ? <span className="block text-[0.78rem] text-moss">{r.l ?? r.k}</span> : null}
                      </span>
                      <ArrowRightIcon className={`shrink-0 text-base text-moss transition-opacity ${i === active ? "opacity-100" : "opacity-0"}`} />
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
