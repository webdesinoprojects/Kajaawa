import { BlurImage as Image } from "@/ui/blur-image";
import { getHomeSettings } from "@/features/settings/server/settings.service";
import { LEAF } from "@/ui/shape";
import { IntroDetails } from "./intro-details";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";

export async function IntroSection() {
  // The first intro paragraph opens the hero; the rest live here, with two photos as quiet depth beside them.
  const { intro, introPhotos, readMore } = await getHomeSettings();
  const [, statement, ...details] = intro;

  return (
    <PhotoTextScope data={introPhotos}>
    <section id="about" aria-label="About Kajaawa" className="scroll-mt-24 py-14 md:py-20">
      <div className="wrap grid gap-10 md:grid-cols-12">
        <p
          data-motion="words"
          className="font-display text-lead font-medium tracking-[-0.02em] md:col-span-10 lg:col-span-9"
        >
          {statement}
        </p>

        <div className="relative hidden md:col-span-4 md:block">
          <div className="sticky top-28 flex gap-4">
            {introPhotos.map((photo, i) => (
              <div
                key={i}
                className={`relative aspect-[3/4] flex-1 overflow-clip ${LEAF} ${i === 1 ? "mt-10" : ""}`}
              >
                <div data-speed={i === 0 ? 0.12 : -0.12} className="absolute -inset-y-[12%] inset-x-0">
                  <Image src={photo.src} alt={photo.alt} fill sizes="(min-width: 768px) 16vw, 1px" className="object-cover" />
                </div>
              </div>
            ))}
          </div>
        </div>

        <IntroDetails paragraphs={details} labels={readMore} />
      </div>
    </section>
    </PhotoTextScope>
  );
}
