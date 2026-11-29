"use client";

import { photoSrc } from "./cabin-photo";
import { SWIPE_SLIDE, SwipeFrame, useSwiper } from "./photo-swiper";

type Photo = { id: string; width: number; height: number };

/**
 * Bildene på hyttesiden: ett stort bilde man blar i ved å sveipe, og små
 * bilder under som viser hvor man er, og som også velger bilde.
 */
export function PhotoGallery({
  photos,
  cabinName,
  base,
}: {
  photos: Photo[];
  cabinName: string;
  /** Hvor bildene hentes fra, se photoSrc. */
  base?: string;
}) {
  const count = photos.length;
  const swiper = useSwiper(count, 1);
  const { index, wanted, goTo } = swiper;
  if (count === 0) return null;
  const frame = "aspect-[3/2] w-full lg:aspect-[2/1]";
  const alt = (i: number) => `${cabinName}, bilde ${i + 1} av ${count}`;
  // Liggende bilder fyller rammen. Stående bilder vises hele, uten beskjæring.
  const fit = (photo: Photo) => (photo.height > photo.width ? "object-contain" : "object-cover");

  return (
    <div className="mb-10">
      {count === 1 ? (
        // Bildene ligger bak innlogging og er allerede forminsket på serveren.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photoSrc(photos[0].id, false, base)}
          alt={alt(0)}
          width={photos[0].width}
          height={photos[0].height}
          decoding="async"
          className={`${frame} rounded-2xl border border-line bg-surface ${fit(photos[0])}`}
        />
      ) : (
        <SwipeFrame
          swiper={swiper}
          count={count}
          label={`${cabinName}, bilder`}
          frame={frame}
          shape="rounded-2xl border border-line"
          surface="bg-surface"
        >
          {photos.map((photo, i) => (
            <div key={photo.id} className={SWIPE_SLIDE}>
              {wanted.has(i) && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={photoSrc(photo.id, false, base)}
                  alt={alt(i)}
                  width={photo.width}
                  height={photo.height}
                  decoding="async"
                  className={`block h-full w-full ${fit(photo)}`}
                />
              )}
            </div>
          ))}
        </SwipeFrame>
      )}
      {count > 1 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {photos.map((photo, i) => (
            <li key={photo.id}>
              <button
                type="button"
                onClick={() => goTo(i)}
                aria-label={`Vis bilde ${i + 1} av ${count}`}
                aria-pressed={i === index}
                className={`block cursor-pointer overflow-hidden rounded-xl border-2 ${
                  i === index ? "border-pine" : "border-transparent hover:border-line"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photoSrc(photo.id, true, base)}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="h-14 w-20 object-cover sm:h-16 sm:w-24"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
