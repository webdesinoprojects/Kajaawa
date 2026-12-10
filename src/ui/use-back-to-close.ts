"use client";

import { useEffect, useLayoutEffect, useRef } from "react";

/**
 * Makes the phone's Back button close a popup / drawer instead of leaving the
 * page: while popups are open, one history entry per open popup sits above the
 * page's own entry. Back closes the top popup only.
 *
 * One shared manager keeps those entries in step with the open popups, after
 * each React commit, so:
 *  - closing with X / Esc / outside tap removes the entry again;
 *  - one popup closing as another opens (Review → Edit opens Modify) reuses the
 *    entry instead of a "go back" racing the new popup and closing it;
 *  - a popup that navigates (search, Modify) should navigate with
 *    `router.replace` and stay open until the page changes: the entry is then
 *    simply gone, and nothing goes back.
 */

type PopupState = { popupDepth?: number } | null;
const depthOf = (state: unknown) => (state as PopupState)?.popupDepth ?? 0;

/** Open popups, oldest first. */
const stack: { close: () => void }[] = [];
/** How many of our entries sit above the page's entry right now. */
let inHistory = 0;
/** Pops we caused ourselves (closing by X), to ignore. */
let ownPops = 0;
let scheduled = false;
let listening = false;

function sync() {
  scheduled = false;
  // A navigation replaced or passed our entries: they are gone.
  const current = depthOf(history.state);
  if (current < inHistory) inHistory = current;
  const want = stack.length;
  if (want > inHistory) {
    for (let d = inHistory + 1; d <= want; d++) history.pushState({ ...(history.state ?? {}), popupDepth: d }, "");
    inHistory = want;
  } else if (want < inHistory && current === inHistory) {
    ownPops++;
    history.go(want - inHistory);
    inHistory = want;
  }
}

function schedule() {
  if (scheduled) return;
  scheduled = true;
  queueMicrotask(sync);
}

function onPop() {
  if (ownPops) {
    ownPops--;
    return;
  }
  const depth = depthOf(history.state);
  inHistory = depth;
  // Back (or Forward past us): close every popup above the entry we landed on.
  while (stack.length > depth) stack.pop()?.close();
}

export function useBackToClose(open: boolean, close: () => void) {
  const closeRef = useRef(close);
  const openRef = useRef(open);
  /** The popup's effect is currently running (false while its page is hidden or unmounted). */
  const live = useRef(false);
  useLayoutEffect(() => {
    closeRef.current = close;
    openRef.current = open;
  });

  useEffect(() => {
    if (!open) return;
    live.current = true;
    if (!listening) {
      window.addEventListener("popstate", onPop);
      listening = true;
    }
    const entry = { close: () => closeRef.current() };
    stack.push(entry);
    schedule();
    return () => {
      const i = stack.indexOf(entry);
      if (i >= 0) {
        stack.splice(i, 1);
        schedule();
      }
      // The page this popup is on was left (a link or search inside it navigated) while it was
      // still open: Next keeps the old page alive for the Back button, so its popup would still
      // be open when the visitor comes back. Close it now. (When the popup was closed on purpose
      // `openRef` is already false by this point, so nothing extra happens.)
      live.current = false;
      // After a tick, so React's dev-mode "unmount and remount" check doesn't close a popup that opened with the page.
      setTimeout(() => {
        if (!live.current && openRef.current) closeRef.current();
      });
    };
  }, [open]);
}
