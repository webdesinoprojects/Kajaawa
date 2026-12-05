import Image from "next/image";

/**
 * Hero photo grid: one wide tile over two smaller ones.
 * The site's photos are landscape (975×600), so the tiles are landscape too:
 * each shows nearly the whole photo at full sharpness (tall pill shapes had to
 * crop a thin strip and enlarge it, which blurred them).
 *
 * `.hero-pop` (CSS) is the load reveal plus a slow idle float.
 */
type Tile = { src: string; alt: string; className: string; sizes: string; delay: number };

const TILES: Tile[] = [
  {
    src: "/media/home/Laitlum-Canyons-1-kaga.jpeg",
    alt: "Clouds over the hills at Laitlum Canyons",
    className: "col-span-2 aspect-[16/10]",
    sizes: "(min-width: 1024px) 38vw, (min-width: 640px) 34rem, 100vw",
    delay: 300,
  },
  {
    src: "/media/home/Dawki-River-5.jpg",
    alt: "A boat on the emerald water of the Dawki river",
    className: "aspect-[4/3]",
    sizes: "(min-width: 1024px) 19vw, (min-width: 640px) 17rem, 50vw",
    delay: 450,
  },
  {
    src: "/media/home/wei-sawdong-falls-2-kaga.jpg",
    alt: "Wei Sawdong Falls, Cherrapunji",
    className: "aspect-[4/3]",
    sizes: "(min-width: 1024px) 19vw, (min-width: 640px) 17rem, 50vw",
    delay: 600,
  },
];

export function HeroGallery() {
  return (
    <div className="mx-auto grid w-full max-w-[34rem] grid-cols-2 gap-3 md:gap-4 lg:max-w-none">
      {TILES.map((tile) => (
        <div
          key={tile.src}
          className={`hero-pop group relative overflow-clip rounded-2xl bg-cloud ${tile.className}`}
          style={{ "--delay": `${tile.delay}ms`, "--float": "-4px" } as React.CSSProperties}
        >
          <Image
            src={tile.src}
            alt={tile.alt}
            fill
            sizes={tile.sizes}
            preload={tile.delay < 400}
            className="object-cover transition-[scale] duration-700 ease-out-expo group-hover:scale-[1.02]"
          />
        </div>
      ))}
    </div>
  );
}
