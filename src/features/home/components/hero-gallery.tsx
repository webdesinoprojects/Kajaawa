import { BlurImage as Image } from "@/ui/blur-image";
import type { SettingPhoto } from "@/content/settings/schema";

/**
 * Hero photo grid: one wide tile over two smaller ones.
 * The site's photos are landscape (975×600), so the tiles are landscape too:
 * each shows nearly the whole photo at full sharpness (tall pill shapes had to
 * crop a thin strip and enlarge it, which blurred them).
 *
 * `.hero-pop` (CSS) is the load reveal plus a slow idle float.
 */
type Tile = { className: string; sizes: string; delay: number };

const TILES: Tile[] = [
  {
    className: "col-span-2 aspect-[16/10]",
    sizes: "(min-width: 1024px) 38vw, (min-width: 640px) 34rem, 100vw",
    delay: 300,
  },
  {
    className: "aspect-[4/3]",
    sizes: "(min-width: 1024px) 19vw, (min-width: 640px) 17rem, 50vw",
    delay: 450,
  },
  {
    className: "aspect-[4/3]",
    sizes: "(min-width: 1024px) 19vw, (min-width: 640px) 17rem, 50vw",
    delay: 600,
  },
];

/** The three hero photos are edited in the admin; each tile keeps its own shape. */
export function HeroGallery({ photos }: { photos: SettingPhoto[] }) {
  return (
    <div className="mx-auto grid w-full max-w-[34rem] grid-cols-2 gap-3 md:gap-4 lg:max-w-none">
      {photos.slice(0, TILES.length).map((photo, i) => {
        const tile = TILES[i]!;
        return (
        <div
          key={i}
          className={`hero-pop group relative overflow-clip rounded-2xl bg-cloud ${tile.className}`}
          style={{ "--delay": `${tile.delay}ms`, "--float": "-4px" } as React.CSSProperties}
        >
          <Image
            src={photo.src}
            alt={photo.alt}
            fill
            sizes={tile.sizes}
            preload={tile.delay < 400}
            className="object-cover transition-[scale] duration-700 ease-out-expo group-hover:scale-[1.02]"
          />
        </div>
        );
      })}
    </div>
  );
}
