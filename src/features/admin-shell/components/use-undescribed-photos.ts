"use client";

import { useEffect, useMemo, useState } from "react";
import { ADMIN_API } from "@/config/admin";
import type { ApiBody } from "@/server/utils/api-response";
import { photosWithoutText } from "../good-to-add";

/**
 * The form's photos with no description at all: none on the page and none in the Gallery. The
 * Gallery is asked when the photos change and after a save (`version`). Until it answers, or if it
 * can't, none are listed: a hint that may be wrong is worse than none.
 */
export function useUndescribedPhotos(data: object, skip: readonly string[] | undefined, version: string, on: boolean): { path: string; src: string }[] {
  const photos = useMemo(() => (on ? photosWithoutText(data, skip) : []), [data, skip, on]);
  const urls = JSON.stringify([...new Set(photos.map((p) => p.src))].sort());
  const [undescribed, setUndescribed] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    if (urls === "[]") return;
    const abort = new AbortController();
    const ask = async () => {
      try {
        const res = await fetch(`${ADMIN_API}/media/undescribed/`, { method: "POST", headers: { "content-type": "application/json" }, body: `{"urls":${urls}}`, signal: abort.signal });
        const reply = (await res.json()) as ApiBody<{ undescribed: string[] }>;
        if (reply.ok && reply.data) setUndescribed(new Set(reply.data.undescribed));
      } catch {
        // Left the page, or no connection: the last answer stays.
      }
    };
    void ask();
    return () => abort.abort();
  }, [urls, version]);

  return useMemo(() => photos.filter((p) => undescribed.has(p.src)), [photos, undescribed]);
}
