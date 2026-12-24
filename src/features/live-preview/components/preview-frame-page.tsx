import { Suspense } from "react";
import { PreviewBridge } from "./preview-bridge";
import { PreviewNote } from "./preview-note";

/** What every live preview page shares: the website's background, the link to the editor, and a waiting line. */
export function PreviewFramePage({ children }: { children: React.ReactNode }) {
  return (
    // The website's own background (the admin's is lighter).
    <div className="min-h-dvh bg-fog">
      <PreviewBridge />
      <Suspense fallback={<p className="p-8 text-moss">Loading the preview…</p>}>{children}</Suspense>
    </div>
  );
}

export const PreviewEnded = () => <PreviewNote>This preview has ended. Close it and open it again from the editor.</PreviewNote>;
