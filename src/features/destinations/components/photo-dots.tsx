/**
 * Headout-style photo dots for multi-image cards: shows up to 5 circular dots in a
 * sliding window. When there are more than 5 photos, the window slides with the active
 * photo so every single image change visibly advances or shifts the dots, and edge dots
 * shrink slightly whenever more photos lie off-screen in that direction.
 *
 * Renders only the dot strip; the caller's wrapper places it over the photo.
 */
const MAX_DOTS = 5;
const DOT_SLOT_PX = 12;

export function PhotoDots({ count, index, onGo }: { count: number; index: number; onGo: (photo: number) => void }) {
  if (count <= 1) return null;
  const clamped = Math.max(0, Math.min(count - 1, index));
  const visible = Math.min(count, MAX_DOTS);
  const start = count <= MAX_DOTS ? 0 : Math.max(0, Math.min(count - MAX_DOTS, clamped - 2));
  const hasLeft = start > 0;
  const hasRight = start + MAX_DOTS < count;

  return (
    <div className="overflow-hidden" style={{ width: visible * DOT_SLOT_PX }}>
      <div
        className="flex items-center transition-transform duration-300 ease-out"
        style={{ transform: `translateX(-${start * DOT_SLOT_PX}px)` }}
      >
        {Array.from({ length: count }, (_, k) => {
          const active = k === clamped;
          const isSmallEdge =
            !active && ((hasLeft && k === start) || (hasRight && k === start + MAX_DOTS - 1));
          const dotClass = active
            ? "size-2 bg-fog shadow-[0_1px_2px_rgb(0_0_0/0.35)]"
            : isSmallEdge
              ? "size-1 bg-fog/55"
              : "size-1.5 bg-fog/65 hover:bg-fog/90";

          return (
            <button
              key={k}
              type="button"
              aria-label={`Photo ${k + 1} of ${count}`}
              aria-pressed={active}
              onClick={(e) => {
                e.stopPropagation();
                onGo(k);
              }}
              className="grid h-4 w-3 shrink-0 cursor-pointer place-items-center"
            >
              <span className={`block rounded-full transition-all duration-300 ${dotClass}`} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
