/**
 * The dots on a card's photo strip: never more than three, however many photos the card
 * has (all of them stay swipeable). The lit dot shows roughly how far through the photos
 * you are: first third, middle, last third. Clicking a dot jumps to the first, middle or
 * last photo. With two photos there are two dots, as before.
 *
 * Renders only the buttons; the caller's wrapper places them on the photo.
 */
const MAX_DOTS = 3;

export function PhotoDots({ count, index, onGo }: { count: number; index: number; onGo: (photo: number) => void }) {
  const dots = Math.min(count, MAX_DOTS);
  const active = dots === count ? index : Math.round((index * (dots - 1)) / (count - 1));
  return (
    <>
      {Array.from({ length: dots }, (_, k) => {
        // The photo a dot stands for: the first, the middle, the last.
        const target = dots === count ? k : Math.round((k * (count - 1)) / (dots - 1));
        return (
          <button key={k} type="button" aria-label={`Photo ${target + 1} of ${count}`} aria-pressed={k === active} onClick={() => onGo(target)} className="grid size-4 cursor-pointer place-items-center">
            <span className={`block rounded-full bg-fog transition-all duration-300 ${k === active ? "h-1.5 w-4" : "size-1.5 opacity-60"}`} />
          </button>
        );
      })}
    </>
  );
}
