import type { ReactNode } from "react";
import { ReadMore } from "@/features/experiences/components/read-more";

/**
 * The text between a cab or taxi page's icons and its cab cards (client request, 29 Dec 2026): the
 * article's opening paragraphs, cut to 3 lines on computers and 5 on phones with "Read more".
 * In the same centred column as the cards.
 */
export function PageIntro({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-[46rem] flex-col gap-3">
      {title ? <h2 className="font-display text-title font-bold tracking-[-0.03em]">{title}</h2> : null}
      <ReadMore lines={3} phoneLines={5} className="flex flex-col gap-4 text-[1.0625rem] leading-relaxed text-moss">
        {children}
      </ReadMore>
    </div>
  );
}
