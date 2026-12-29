"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";

/**
 * A new, empty form each time an "Add …" page is opened after it was used. Next keeps the last few
 * pages alive while they are hidden (Cache Components, <Activity>), so without this the form comes
 * back as it was left: still filled in and stuck on "Saving…" (29 Dec 2026, cab types).
 *
 * Give the form `key={formKey}`, and call `finish()` once it has added its record. The form is
 * then replaced when its page is hidden, so nothing changes in front of the user. A half-typed form
 * that wasn't finished is kept.
 */
export function useFreshForm(): [formKey: number, finish: () => void] {
  const [formKey, setFormKey] = useState(0);
  const finished = useRef(false);
  // The cleanup runs when the page is hidden, not only when it is removed.
  useLayoutEffect(
    () => () => {
      if (!finished.current) return;
      finished.current = false;
      setFormKey((k) => k + 1);
    },
    [],
  );
  const finish = useCallback(() => {
    finished.current = true;
  }, []);
  return [formKey, finish];
}
